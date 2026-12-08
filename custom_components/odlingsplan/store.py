"""Persistent storage for Odlingsplan."""

from __future__ import annotations

from collections.abc import Callable
from datetime import date, timedelta
import logging
from typing import Any
import uuid

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    ACTIVE_STATUSES,
    DEFAULT_CATEGORIES,
    DEFAULT_LOCATIONS,
    DEFAULT_SHOPS,
    PURCHASE_STATUSES,
    PURCHASE_TO_BUY,
    STATUS_PLANNED,
    STATUSES,
    STORAGE_KEY,
    STORAGE_VERSION,
)

_LOGGER = logging.getLogger(__name__)

DATE_FIELDS = (
    "planned_sow_date",
    "sown_date",
    "planted_date",
    "expected_harvest_date",
    "last_watered",
)
TEXT_FIELDS = ("name", "variety", "category", "location", "shop", "notes")


def parse_date(value: Any) -> date | None:
    """Parse an ISO date string, returning None for empty or invalid input."""
    if not value:
        return None
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def new_plant(data: dict[str, Any]) -> dict[str, Any]:
    """Return a plant dict with all fields present."""
    plant: dict[str, Any] = {
        "id": uuid.uuid4().hex[:12],
        "name": "",
        "variety": "",
        "category": "",
        "location": "",
        "self_pollinating": None,
        "shop": "",
        "purchase_status": PURCHASE_TO_BUY,
        "status": STATUS_PLANNED,
        "planned_sow_date": None,
        "sown_date": None,
        "planted_date": None,
        "expected_harvest_date": None,
        "watering_interval_days": None,
        "last_watered": None,
        "notes": "",
        "photos": [],
        "created": dt_util.now().isoformat(),
    }
    plant.update(clean_plant_input(data))
    return plant


def clean_plant_input(data: dict[str, Any]) -> dict[str, Any]:
    """Validate and normalise user supplied plant fields."""
    out: dict[str, Any] = {}
    for key in TEXT_FIELDS:
        if key in data:
            out[key] = str(data[key] or "").strip()
    for key in DATE_FIELDS:
        if key in data:
            parsed = parse_date(data[key])
            out[key] = parsed.isoformat() if parsed else None
    if "self_pollinating" in data:
        value = data["self_pollinating"]
        out["self_pollinating"] = None if value is None else bool(value)
    if "watering_interval_days" in data:
        value = data["watering_interval_days"]
        try:
            interval = int(value) if value not in (None, "") else None
        except (TypeError, ValueError):
            interval = None
        out["watering_interval_days"] = interval if interval and interval > 0 else None
    if data.get("status") in STATUSES:
        out["status"] = data["status"]
    if data.get("purchase_status") in PURCHASE_STATUSES:
        out["purchase_status"] = data["purchase_status"]
    return out


def next_watering(plant: dict[str, Any]) -> date | None:
    """Return the date the plant should be watered next, if it has a schedule."""
    interval = plant.get("watering_interval_days")
    if not interval or plant.get("status") not in ACTIVE_STATUSES:
        return None
    last = parse_date(plant.get("last_watered"))
    if last is None:
        # Never watered: due from the day it was planted or sown, or today.
        start = parse_date(plant.get("planted_date")) or parse_date(
            plant.get("sown_date")
        )
        return start or dt_util.now().date()
    return last + timedelta(days=interval)


class OdlingsplanStore:
    """Holds all plants and settings and saves them to .storage."""

    def __init__(self, hass: HomeAssistant) -> None:
        """Initialise the store."""
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.plants: dict[str, dict[str, Any]] = {}
        self.settings: dict[str, list[str]] = {}
        self._listeners: list[Callable[[], None]] = []

    async def async_load(self) -> None:
        """Load data from disk."""
        data = await self._store.async_load() or {}
        self.plants = {p["id"]: p for p in data.get("plants", [])}
        self.settings = data.get("settings") or {
            "categories": list(DEFAULT_CATEGORIES),
            "locations": list(DEFAULT_LOCATIONS),
            "shops": list(DEFAULT_SHOPS),
        }

    def _data(self) -> dict[str, Any]:
        return {"plants": list(self.plants.values()), "settings": self.settings}

    @callback
    def async_add_listener(self, listener: Callable[[], None]) -> Callable[[], None]:
        """Register a callback that runs after every change."""
        self._listeners.append(listener)

        @callback
        def remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return remove

    @callback
    def async_notify(self) -> None:
        """Call all listeners."""
        for listener in list(self._listeners):
            listener()

    async def _async_changed(self) -> None:
        await self._store.async_save(self._data())
        self.async_notify()

    def as_dict(self) -> dict[str, Any]:
        """Return everything, with computed fields, for the frontend."""
        plants = []
        for plant in self.plants.values():
            nxt = next_watering(plant)
            plants.append({**plant, "next_watering": nxt.isoformat() if nxt else None})
        plants.sort(key=lambda p: (p.get("category") or "~", p.get("name", "").lower()))
        return {"plants": plants, "settings": self.settings}

    def find(self, key: str) -> dict[str, Any] | None:
        """Find a plant by id or (case insensitive) name."""
        if key in self.plants:
            return self.plants[key]
        key_lower = key.strip().lower()
        for plant in self.plants.values():
            if plant["name"].lower() == key_lower:
                return plant
        return None

    async def async_create(self, data: dict[str, Any]) -> dict[str, Any]:
        """Create a plant."""
        plant = new_plant(data)
        if not plant["name"]:
            raise ValueError("Namn saknas")
        self.plants[plant["id"]] = plant
        self._remember_choices(plant)
        await self._async_changed()
        return plant

    async def async_update(self, plant_id: str, data: dict[str, Any]) -> dict[str, Any]:
        """Update a plant."""
        plant = self.plants[plant_id]
        changes = clean_plant_input(data)
        if "name" in changes and not changes["name"]:
            raise ValueError("Namn saknas")
        plant.update(changes)
        self._remember_choices(plant)
        await self._async_changed()
        return plant

    async def async_delete(self, plant_id: str) -> dict[str, Any]:
        """Delete a plant. Photos on disk are kept."""
        plant = self.plants.pop(plant_id)
        await self._async_changed()
        return plant

    async def async_water(self, plant_id: str, when: date | None = None) -> None:
        """Log a watering."""
        when = when or dt_util.now().date()
        self.plants[plant_id]["last_watered"] = when.isoformat()
        await self._async_changed()

    async def async_add_photo(self, plant_id: str, photo: dict[str, Any]) -> None:
        """Add photo metadata to a plant."""
        self.plants[plant_id].setdefault("photos", []).append(photo)
        self.plants[plant_id]["photos"].sort(key=lambda p: p["taken"])
        await self._async_changed()

    async def async_remove_photo(self, plant_id: str, filename: str) -> None:
        """Remove photo metadata from a plant."""
        plant = self.plants[plant_id]
        plant["photos"] = [p for p in plant.get("photos", []) if p["filename"] != filename]
        await self._async_changed()

    async def async_save_settings(self, settings: dict[str, Any]) -> None:
        """Save the choice lists (categories, locations, shops)."""
        for key in ("categories", "locations", "shops"):
            if key in settings:
                values = [str(v).strip() for v in settings[key] if str(v).strip()]
                self.settings[key] = list(dict.fromkeys(values))
        await self._async_changed()

    def _remember_choices(self, plant: dict[str, Any]) -> None:
        """Add new categories, locations and shops to the choice lists."""
        for field, key in (
            ("category", "categories"),
            ("location", "locations"),
            ("shop", "shops"),
        ):
            value = plant.get(field)
            if value and value not in self.settings.setdefault(key, []):
                self.settings[key].append(value)
