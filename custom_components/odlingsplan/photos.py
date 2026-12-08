"""Photo storage and timelapse for Odlingsplan."""

from __future__ import annotations

import asyncio
from datetime import datetime
from http import HTTPStatus
import logging
from pathlib import Path
import shutil
import tempfile
from typing import Any

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util, slugify

from .const import DOMAIN, MEDIA_SUBDIR

_LOGGER = logging.getLogger(__name__)

ALLOWED_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"}
TIMELAPSE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}


def media_root(hass: HomeAssistant) -> Path:
    """Return the folder that holds all Odlingsplan photos."""
    base = hass.config.media_dirs.get("local") or hass.config.path("media")
    return Path(base) / MEDIA_SUBDIR


def plant_folder(plant: dict[str, Any]) -> str:
    """Return the folder name (relative to media root) for a plant."""
    if plant.get("photos"):
        return plant["photos"][0]["filename"].split("/", 1)[0]
    return f"{slugify(plant['name']) or 'planta'}_{plant['id']}"


def safe_path(hass: HomeAssistant, relative: str) -> Path | None:
    """Resolve a relative photo path, refusing anything outside the media root."""
    root = media_root(hass).resolve()
    path = (root / relative).resolve()
    if root not in path.parents:
        return None
    return path


def _write_file(path: Path, source: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("wb") as dest:
        shutil.copyfileobj(source, dest)


def _unique(path: Path) -> Path:
    candidate, n = path, 1
    while candidate.exists():
        candidate = path.with_stem(f"{path.stem}_{n}")
        n += 1
    return candidate


def photo_relative_name(plant: dict[str, Any], taken: datetime, suffix: str) -> str:
    """Return folder/filename for a new photo, named by when it was taken."""
    return f"{plant_folder(plant)}/{taken.strftime('%Y-%m-%d_%H%M%S')}{suffix.lower()}"


async def async_save_upload(
    hass: HomeAssistant, plant: dict[str, Any], fileobj: Any, filename: str, taken: datetime
) -> dict[str, Any]:
    """Save an uploaded photo and return its metadata."""
    suffix = Path(filename or "").suffix.lower() or ".jpg"
    if suffix not in ALLOWED_SUFFIXES:
        raise ValueError(f"Filtypen {suffix} stöds inte")
    path = _unique(media_root(hass) / photo_relative_name(plant, taken, suffix))
    await hass.async_add_executor_job(_write_file, path, fileobj)
    return {
        "filename": str(path.relative_to(media_root(hass))),
        "taken": taken.isoformat(),
    }


async def async_copy_file(
    hass: HomeAssistant, plant: dict[str, Any], source: str
) -> dict[str, Any]:
    """Copy a file already on disk (for example a camera snapshot) into the plant folder."""
    src = Path(source)
    if not hass.config.is_allowed_path(str(src)):
        raise ValueError(
            f"{source} är inte en tillåten sökväg (lägg till mappen i allowlist_external_dirs)"
        )
    if not await hass.async_add_executor_job(src.is_file):
        raise ValueError(f"Filen {source} finns inte")

    def _copy() -> Path:
        dest = _unique(
            media_root(hass)
            / photo_relative_name(plant, dt_util.now(), src.suffix or ".jpg")
        )
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dest)
        return dest

    dest = await hass.async_add_executor_job(_copy)
    return {
        "filename": str(dest.relative_to(media_root(hass))),
        "taken": dt_util.now().isoformat(),
    }


async def async_delete_file(hass: HomeAssistant, relative: str) -> None:
    """Delete a photo file from disk."""
    path = safe_path(hass, relative)
    if path is not None:
        await hass.async_add_executor_job(lambda: path.unlink(missing_ok=True))


async def async_create_timelapse(
    hass: HomeAssistant, plant: dict[str, Any], fps: int, width: int
) -> str:
    """Create an mp4 timelapse of a plant's photos with ffmpeg. Returns the relative path."""
    photos = [
        p
        for p in plant.get("photos", [])
        if Path(p["filename"]).suffix.lower() in TIMELAPSE_SUFFIXES
    ]
    if len(photos) < 2:
        raise ValueError("Det behövs minst två bilder (jpg, png eller webp) för en timelapse")

    root = media_root(hass)
    folder = plant_folder(plant)
    out_rel = f"{folder}/timelapse_{dt_util.now().strftime('%Y-%m-%d_%H%M%S')}.mp4"
    height = int(width * 9 / 16) // 2 * 2
    frame = 1 / max(fps, 1)

    def _list_file() -> str:
        with tempfile.NamedTemporaryFile(
            "w", suffix=".txt", delete=False, encoding="utf-8"
        ) as tmp:
            for photo in photos:
                path = str(root / photo["filename"]).replace("'", "'\\''")
                tmp.write(f"file '{path}'\nduration {frame}\n")
            # The concat demuxer ignores the last duration unless the file repeats.
            tmp.write(f"file '{path}'\n")
            return tmp.name

    list_path = await hass.async_add_executor_job(_list_file)
    vf = (
        f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,format=yuv420p"
    )
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
        "-i", list_path, "-vf", vf, "-r", "30", "-c:v", "libx264",
        "-movflags", "+faststart", str(root / out_rel),
    ]  # fmt: skip
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
        )
        _, stderr = await proc.communicate()
    finally:
        await hass.async_add_executor_job(lambda: Path(list_path).unlink(missing_ok=True))
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg misslyckades: {stderr.decode(errors='replace')[:500]}")
    return out_rel


class PhotoUploadView(HomeAssistantView):
    """Receive photo uploads from the card."""

    url = "/api/odlingsplan/photo/{plant_id}"
    name = "api:odlingsplan:photo_upload"
    requires_auth = True

    async def post(self, request: web.Request, plant_id: str) -> web.Response:
        """Handle an upload (multipart form with 'file' and optional 'taken')."""
        hass: HomeAssistant = request.app["hass"]
        store = hass.data[DOMAIN]["store"]
        plant = store.plants.get(plant_id)
        if plant is None:
            return self.json_message("Okänd planta", HTTPStatus.NOT_FOUND)
        data = await request.post()
        upload = data.get("file")
        if upload is None or not hasattr(upload, "file"):
            return self.json_message("Ingen fil", HTTPStatus.BAD_REQUEST)
        taken = dt_util.parse_datetime(str(data.get("taken") or "")) or dt_util.now()
        taken = dt_util.as_local(taken)
        try:
            photo = await async_save_upload(hass, plant, upload.file, upload.filename, taken)
        except ValueError as err:
            return self.json_message(str(err), HTTPStatus.BAD_REQUEST)
        await store.async_add_photo(plant_id, photo)
        return self.json(photo)


MAP_FOLDER = "_kartor"


class MapImageUploadView(HomeAssistantView):
    """Receive a background image (for example a satellite photo) for a map."""

    url = "/api/odlingsplan/map/{map_id}"
    name = "api:odlingsplan:map_upload"
    requires_auth = True

    async def post(self, request: web.Request, map_id: str) -> web.Response:
        """Handle the upload (multipart form with 'file')."""
        hass: HomeAssistant = request.app["hass"]
        store = hass.data[DOMAIN]["store"]
        garden_map = store.get_map(map_id)
        if garden_map is None:
            return self.json_message("Okänd karta", HTTPStatus.NOT_FOUND)
        data = await request.post()
        upload = data.get("file")
        if upload is None or not hasattr(upload, "file"):
            return self.json_message("Ingen fil", HTTPStatus.BAD_REQUEST)
        suffix = Path(upload.filename or "").suffix.lower() or ".jpg"
        if suffix not in TIMELAPSE_SUFFIXES:
            return self.json_message("Använd jpg, png eller webp", HTTPStatus.BAD_REQUEST)
        relative = f"{MAP_FOLDER}/{map_id}_{dt_util.now().strftime('%Y%m%d%H%M%S')}{suffix}"
        await hass.async_add_executor_job(
            _write_file, media_root(hass) / relative, upload.file
        )
        old = garden_map.get("image")
        await store.async_set_map_image(map_id, relative)
        if old:
            await async_delete_file(hass, old)
        return self.json({"image": relative})


class PhotoFileView(HomeAssistantView):
    """Serve photos to the card."""

    url = "/api/odlingsplan/media/{path:.+}"
    name = "api:odlingsplan:media"
    requires_auth = True

    async def get(self, request: web.Request, path: str) -> web.StreamResponse:
        """Return a photo file."""
        hass: HomeAssistant = request.app["hass"]
        full = safe_path(hass, path)
        if full is None or not await hass.async_add_executor_job(full.is_file):
            return web.Response(status=HTTPStatus.NOT_FOUND)
        return web.FileResponse(full, headers={"Cache-Control": "private, max-age=86400"})
