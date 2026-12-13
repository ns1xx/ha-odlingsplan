"""Odlingsplan: a planting plan and calendar for Home Assistant."""

from __future__ import annotations

from datetime import date
import logging
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import (
    HomeAssistant,
    ServiceCall,
    ServiceResponse,
    SupportsResponse,
    callback,
)
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
import homeassistant.helpers.config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.event import async_track_time_change
from homeassistant.helpers.typing import ConfigType

from . import photos
from .const import CARD_FILE, CARD_URL, DOMAIN, NAME, PANEL_URL_PATH, VERSION
from .store import EVENT_TYPES, OdlingsplanStore

_LOGGER = logging.getLogger(__name__)

PLATFORMS = [Platform.BUTTON, Platform.CALENDAR, Platform.SENSOR, Platform.TODO]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up the parts that do not depend on a config entry."""
    hass.http.register_view(photos.PhotoUploadView())
    hass.http.register_view(photos.PhotoFileView())
    hass.http.register_view(photos.MapImageUploadView())
    for command in (
        ws_get,
        ws_subscribe,
        ws_save_plant,
        ws_delete_plant,
        ws_water,
        ws_delete_photo,
        ws_save_settings,
        ws_timelapse,
        ws_copy_plant,
        ws_save_map,
        ws_delete_map,
        ws_add_event,
        ws_delete_event,
        ws_save_seed,
        ws_delete_seed,
        ws_save_journal,
    ):
        websocket_api.async_register_command(hass, command)
    _register_services(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Odlingsplan from a config entry."""
    store = OdlingsplanStore(hass)
    await store.async_load()
    hass.data[DOMAIN] = {"store": store, "entry": entry}

    # Dates like "days until watering" change at midnight.
    entry.async_on_unload(
        async_track_time_change(
            hass, lambda _now: store.async_notify(), hour=0, minute=0, second=5
        )
    )
    entry.async_on_unload(store.async_add_listener(lambda: _sync_devices(hass, entry)))

    await _async_register_frontend(hass)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    _sync_devices(hass, entry)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry."""
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        frontend.async_remove_panel(hass, PANEL_URL_PATH)
        hass.data.pop(DOMAIN, None)
    return unloaded


async def _async_register_frontend(hass: HomeAssistant) -> None:
    """Serve the card, load it on every dashboard and add a sidebar panel."""
    if not hass.data.get(f"{DOMAIN}_static"):
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(
                    CARD_URL, str(Path(__file__).parent / "frontend"), cache_headers=False
                )
            ]
        )
        frontend.add_extra_js_url(hass, f"{CARD_URL}/{CARD_FILE}?v={VERSION}")
        hass.data[f"{DOMAIN}_static"] = True
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name="odlingsplan-panel",
        sidebar_title=NAME,
        sidebar_icon="mdi:sprout",
        module_url=f"{CARD_URL}/{CARD_FILE}?v={VERSION}",
        require_admin=False,
    )


@callback
def _sync_devices(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Keep one device per plant: rename on change, remove when deleted."""
    store: OdlingsplanStore = hass.data[DOMAIN]["store"]
    registry = dr.async_get(hass)
    for device in dr.async_entries_for_config_entry(registry, entry.entry_id):
        plant_id = next((i[1] for i in device.identifiers if i[0] == DOMAIN), None)
        if plant_id is None or plant_id == entry.entry_id:
            continue  # the shared "Odlingsplan" device
        plant = store.plants.get(plant_id)
        if plant is None:
            registry.async_remove_device(device.id)
        elif device.name != plant["name"] or device.model != (plant["category"] or None):
            registry.async_update_device(
                device.id, name=plant["name"], model=plant["category"] or None
            )


def _store(hass: HomeAssistant) -> OdlingsplanStore:
    if DOMAIN not in hass.data:
        raise HomeAssistantError("Odlingsplan är inte inläst")
    return hass.data[DOMAIN]["store"]


def _plant(hass: HomeAssistant, key: str) -> dict[str, Any]:
    plant = _store(hass).find(key)
    if plant is None:
        raise ServiceValidationError(f"Hittar ingen planta som heter eller har id '{key}'")
    return plant


# ---------------------------------------------------------------- websocket


@websocket_api.websocket_command({vol.Required("type"): "odlingsplan/get"})
@callback
def ws_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """Return all plants and settings."""
    connection.send_result(msg["id"], _store(hass).as_dict())


@websocket_api.websocket_command({vol.Required("type"): "odlingsplan/subscribe"})
@callback
def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Send the full data now and after every change."""
    store = _store(hass)

    @callback
    def send() -> None:
        connection.send_message(websocket_api.event_message(msg["id"], store.as_dict()))

    connection.subscriptions[msg["id"]] = store.async_add_listener(send)
    connection.send_result(msg["id"])
    send()


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/plant/save",
        vol.Optional("plant_id"): str,
        vol.Required("plant"): dict,
    }
)
@websocket_api.async_response
async def ws_save_plant(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Create or update a plant."""
    store = _store(hass)
    data = {k: v for k, v in msg["plant"].items() if k not in ("id", "photos", "created")}
    try:
        if msg.get("plant_id"):
            if msg["plant_id"] not in store.plants:
                connection.send_error(msg["id"], "not_found", "Okänd planta")
                return
            plant = await store.async_update(msg["plant_id"], data)
        else:
            plant = await store.async_create(data)
    except ValueError as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    connection.send_result(msg["id"], plant)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/plant/delete",
        vol.Required("plant_id"): str,
        vol.Optional("delete_photos", default=False): bool,
    }
)
@websocket_api.async_response
async def ws_delete_plant(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Delete a plant, and optionally its photos."""
    store = _store(hass)
    if msg["plant_id"] not in store.plants:
        connection.send_error(msg["id"], "not_found", "Okänd planta")
        return
    plant = await store.async_delete(msg["plant_id"])
    if msg["delete_photos"]:
        for photo in plant.get("photos", []):
            await photos.async_delete_file(hass, photo["filename"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/plant/water",
        vol.Required("plant_id"): str,
        vol.Optional("date"): str,
    }
)
@websocket_api.async_response
async def ws_water(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Log a watering."""
    store = _store(hass)
    if msg["plant_id"] not in store.plants:
        connection.send_error(msg["id"], "not_found", "Okänd planta")
        return
    when = date.fromisoformat(msg["date"]) if msg.get("date") else None
    await store.async_water(msg["plant_id"], when)
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/photo/delete",
        vol.Required("plant_id"): str,
        vol.Required("filename"): str,
    }
)
@websocket_api.async_response
async def ws_delete_photo(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Delete a photo."""
    store = _store(hass)
    plant = store.plants.get(msg["plant_id"])
    if plant is None or not any(p["filename"] == msg["filename"] for p in plant["photos"]):
        connection.send_error(msg["id"], "not_found", "Okänd bild")
        return
    await photos.async_delete_file(hass, msg["filename"])
    await store.async_remove_photo(msg["plant_id"], msg["filename"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/settings/save",
        vol.Required("settings"): dict,
    }
)
@websocket_api.async_response
async def ws_save_settings(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Save choice lists."""
    await _store(hass).async_save_settings(msg["settings"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/timelapse",
        vol.Required("plant_id"): str,
        vol.Optional("fps", default=4): vol.All(int, vol.Range(min=1, max=30)),
    }
)
@websocket_api.async_response
async def ws_timelapse(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Create a timelapse video."""
    plant = _store(hass).plants.get(msg["plant_id"])
    if plant is None:
        connection.send_error(msg["id"], "not_found", "Okänd planta")
        return
    try:
        path = await photos.async_create_timelapse(hass, plant, msg["fps"], 1280)
    except (ValueError, RuntimeError, OSError) as err:
        connection.send_error(msg["id"], "failed", str(err))
        return
    connection.send_result(msg["id"], {"path": path})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/plant/copy",
        vol.Required("plant_id"): str,
        vol.Required("year"): vol.All(int, vol.Range(min=1900, max=3000)),
    }
)
@websocket_api.async_response
async def ws_copy_plant(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Plan a plant again for another year."""
    store = _store(hass)
    if msg["plant_id"] not in store.plants:
        connection.send_error(msg["id"], "not_found", "Okänd planta")
        return
    plant = await store.async_copy(msg["plant_id"], msg["year"])
    connection.send_result(msg["id"], plant)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/map/save",
        vol.Optional("map_id"): str,
        vol.Required("map"): {
            vol.Optional("name"): str,
            vol.Optional("areas"): [
                {
                    vol.Optional("id"): str,
                    vol.Required("location"): str,
                    vol.Required("points"): [vol.ExactSequence([vol.Coerce(float), vol.Coerce(float)])],
                    vol.Optional("rows"): vol.Any(None, vol.Coerce(int)),
                    vol.Optional("row_direction"): vol.Any(None, vol.Coerce(int)),
                }
            ],
        },
    }
)
@websocket_api.async_response
async def ws_save_map(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Create or update a map."""
    try:
        garden_map = await _store(hass).async_save_map(msg.get("map_id"), msg["map"])
    except KeyError:
        connection.send_error(msg["id"], "not_found", "Okänd karta")
        return
    connection.send_result(msg["id"], garden_map)


@websocket_api.websocket_command(
    {vol.Required("type"): "odlingsplan/map/delete", vol.Required("map_id"): str}
)
@websocket_api.async_response
async def ws_delete_map(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Delete a map and its image."""
    store = _store(hass)
    if store.get_map(msg["map_id"]) is None:
        connection.send_error(msg["id"], "not_found", "Okänd karta")
        return
    garden_map = await store.async_delete_map(msg["map_id"])
    if garden_map.get("image"):
        await photos.async_delete_file(hass, garden_map["image"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/event/add",
        vol.Required("plant_id"): str,
        vol.Required("event"): {
            vol.Required("type"): str,
            vol.Optional("date"): vol.Any(str, None),
            vol.Optional("note"): vol.Any(str, None),
        },
    }
)
@websocket_api.async_response
async def ws_add_event(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Log an event on a plant."""
    store = _store(hass)
    if msg["plant_id"] not in store.plants:
        connection.send_error(msg["id"], "not_found", "Okänd planta")
        return
    try:
        event = await store.async_add_event(msg["plant_id"], msg["event"])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    connection.send_result(msg["id"], event)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/event/delete",
        vol.Required("plant_id"): str,
        vol.Required("event_id"): str,
    }
)
@websocket_api.async_response
async def ws_delete_event(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Delete an event."""
    store = _store(hass)
    if msg["plant_id"] not in store.plants:
        connection.send_error(msg["id"], "not_found", "Okänd planta")
        return
    await store.async_delete_event(msg["plant_id"], msg["event_id"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/seed/save",
        vol.Optional("seed_id"): str,
        vol.Required("seed"): dict,
    }
)
@websocket_api.async_response
async def ws_save_seed(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Create or update a variety in the seed bank."""
    store = _store(hass)
    if msg.get("seed_id") and msg["seed_id"] not in store.seeds:
        connection.send_error(msg["id"], "not_found", "Okänd sort")
        return
    try:
        seed = await store.async_save_seed(msg.get("seed_id"), msg["seed"])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    connection.send_result(msg["id"], seed)


@websocket_api.websocket_command(
    {vol.Required("type"): "odlingsplan/seed/delete", vol.Required("seed_id"): str}
)
@websocket_api.async_response
async def ws_delete_seed(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Delete a variety."""
    store = _store(hass)
    if msg["seed_id"] not in store.seeds:
        connection.send_error(msg["id"], "not_found", "Okänd sort")
        return
    await store.async_delete_seed(msg["seed_id"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "odlingsplan/seed/journal",
        vol.Required("seed_id"): str,
        vol.Required("year"): vol.All(int, vol.Range(min=1900, max=3000)),
        vol.Optional("rating"): vol.Any(None, int, str),
        vol.Optional("notes"): vol.Any(None, str),
    }
)
@websocket_api.async_response
async def ws_save_journal(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Save how a variety did in one year."""
    store = _store(hass)
    if msg["seed_id"] not in store.seeds:
        connection.send_error(msg["id"], "not_found", "Okänd sort")
        return
    journal = await store.async_save_journal(
        msg["seed_id"], msg["year"], msg.get("rating"), msg.get("notes") or ""
    )
    connection.send_result(msg["id"], journal)


# ---------------------------------------------------------------- services


def _register_services(hass: HomeAssistant) -> None:
    async def water(call: ServiceCall) -> None:
        plant = _plant(hass, call.data["plant"])
        await _store(hass).async_water(plant["id"], call.data.get("date"))

    async def add_photo(call: ServiceCall) -> None:
        plant = _plant(hass, call.data["plant"])
        try:
            photo = await photos.async_copy_file(hass, plant, call.data["file_path"])
        except ValueError as err:
            raise ServiceValidationError(str(err)) from err
        await _store(hass).async_add_photo(plant["id"], photo)

    async def create_timelapse(call: ServiceCall) -> ServiceResponse:
        plant = _plant(hass, call.data["plant"])
        try:
            path = await photos.async_create_timelapse(
                hass, plant, call.data["fps"], call.data["width"]
            )
        except ValueError as err:
            raise ServiceValidationError(str(err)) from err
        except (RuntimeError, OSError) as err:
            raise HomeAssistantError(str(err)) from err
        return {"path": str(photos.media_root(hass) / path)}

    async def log_event(call: ServiceCall) -> None:
        plant = _plant(hass, call.data["plant"])
        try:
            await _store(hass).async_add_event(
                plant["id"],
                {
                    "type": call.data["type"],
                    "date": call.data.get("date"),
                    "note": call.data.get("note"),
                },
            )
        except ValueError as err:
            raise ServiceValidationError(str(err)) from err

    hass.services.async_register(
        DOMAIN,
        "log_event",
        log_event,
        schema=vol.Schema(
            {
                vol.Required("plant"): cv.string,
                vol.Required("type"): vol.In(list(EVENT_TYPES)),
                vol.Optional("date"): cv.date,
                vol.Optional("note"): cv.string,
            }
        ),
    )

    async def set_status(call: ServiceCall) -> None:
        plant = _plant(hass, call.data["plant"])
        store = _store(hass)
        status = call.data.get("status")
        if status in ("sown", "planted", "harvested"):
            # Logging the event fills in the date and moves the status forward.
            await store.async_add_event(plant["id"], {"type": status})
        if status:
            await store.async_update(plant["id"], {"status": status})
        if "purchase_status" in call.data:
            await store.async_update(
                plant["id"], {"purchase_status": call.data["purchase_status"]}
            )

    hass.services.async_register(
        DOMAIN,
        "water",
        water,
        schema=vol.Schema({vol.Required("plant"): cv.string, vol.Optional("date"): cv.date}),
    )
    hass.services.async_register(
        DOMAIN,
        "add_photo",
        add_photo,
        schema=vol.Schema(
            {vol.Required("plant"): cv.string, vol.Required("file_path"): cv.string}
        ),
    )
    hass.services.async_register(
        DOMAIN,
        "create_timelapse",
        create_timelapse,
        schema=vol.Schema(
            {
                vol.Required("plant"): cv.string,
                vol.Optional("fps", default=4): vol.All(vol.Coerce(int), vol.Range(1, 30)),
                vol.Optional("width", default=1280): vol.All(
                    vol.Coerce(int), vol.Range(320, 3840)
                ),
            }
        ),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN,
        "set_status",
        set_status,
        schema=vol.Schema(
            {
                vol.Required("plant"): cv.string,
                vol.Optional("status"): vol.In(["planned", "sown", "planted", "harvested"]),
                vol.Optional("purchase_status"): vol.In(["to_buy", "bought", "not_needed"]),
            }
        ),
    )
