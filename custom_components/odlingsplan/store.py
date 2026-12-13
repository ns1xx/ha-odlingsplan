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
    VERSION,
)

_LOGGER = logging.getLogger(__name__)

PLANT_FIELDS: dict[str, str] = {
    "name": "text",
    "variety": "text",
    "variety_id": "id",
    "category": "text",
    "location": "text",
    "row": "text",
    "sow_location": "text",
    "shop": "text",
    "notes": "text",
    "self_pollinating": "bool3",
    "sowing_method": "sowing_method",
    "status": "status",
    "purchase_status": "purchase",
    "planned_sow_date": "date",
    "sown_date": "date",
    "emerged_date": "date",
    "planted_date": "date",
    "expected_harvest_date": "date",
    "harvested_date": "date",
    "last_watered": "date",
    "watering_interval_days": "int",
    "year": "year",
    "quantity": "number",
    "quantity_unit": "text",
    "harvest_amount": "number",
    "harvest_unit": "text",
    "result_rating": "rating",
    "result_notes": "text",
    "storage_rating": "rating",
    "storage_months": "number",
    "storage_notes": "text",
}
SEED_FIELDS: dict[str, str] = {
    "name": "text",
    "variety": "text",
    "category": "text",
    "shop": "text",
    "self_pollinating": "bool3",
    "sowing_method": "sowing_method",
    "sow_period": "text",
    "sowing_instructions": "text",
    "germination_days_min": "int",
    "germination_days_max": "int",
    "days_to_maturity": "int",
    "maturity_from": "maturity_from",
    "plant_spacing_cm": "int",
    "row_spacing_cm": "int",
    "notes": "text",
}
ENUMS = {
    "status": STATUSES,
    "purchase": PURCHASE_STATUSES,
    "sowing_method": ["pre", "direct"],
    "maturity_from": ["sow", "plant"],
}
COPY_FIELDS = (
    "name",
    "variety",
    "variety_id",
    "category",
    "location",
    "sow_location",
    "self_pollinating",
    "sowing_method",
    "shop",
    "watering_interval_days",
    "quantity",
    "quantity_unit",
    "harvest_unit",
)

# Event types and the date field (and status) each one fills in.
EVENT_TYPES = {
    "sown": ("sown_date", "sown"),
    "emerged": ("emerged_date", None),
    "transplanted": (None, None),
    "planted": ("planted_date", "planted"),
    "weeded": (None, None),
    "fertilized": (None, None),
    "harvested": ("harvested_date", "harvested"),
    "other": (None, None),
}
STATUS_ORDER = {status: i for i, status in enumerate(STATUSES)}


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


def _clean_value(kind: str, value: Any) -> Any:
    """Normalise one value of the given kind. Returns ... to skip invalid input."""
    if kind == "text":
        return str(value or "").strip()
    if kind == "id":
        return str(value).strip() if value else None
    if kind == "date":
        parsed = parse_date(value)
        return parsed.isoformat() if parsed else None
    if kind == "bool3":
        return None if value is None or value == "" else bool(value)
    if kind in ("int", "number", "rating", "year"):
        if value in (None, ""):
            return None
        try:
            number = float(str(value).replace(",", "."))
        except (TypeError, ValueError):
            return None
        if number < 0:
            return None
        if kind == "int":
            return int(number) if number >= 1 else None
        if kind == "rating":
            return int(number) if 1 <= number <= 5 else None
        if kind == "year":
            return int(number) if 1900 < number < 3000 else ...
        return int(number) if number.is_integer() else number
    if kind in ENUMS:
        if value in ENUMS[kind]:
            return value
        if kind in ("sowing_method", "maturity_from") and not value:
            return None
        return ...
    return ...


def clean_input(data: dict[str, Any], spec: dict[str, str]) -> dict[str, Any]:
    """Validate and normalise user supplied fields according to a spec."""
    out: dict[str, Any] = {}
    for key, kind in spec.items():
        if key in data:
            value = _clean_value(kind, data[key])
            if value is not ...:
                out[key] = value
    return out


def clean_plant_input(data: dict[str, Any]) -> dict[str, Any]:
    """Validate plant fields."""
    return clean_input(data, PLANT_FIELDS)


PLANT_DEFAULTS: dict[str, Any] = {
    **{key: ("" if kind == "text" else None) for key, kind in PLANT_FIELDS.items()},
    "status": STATUS_PLANNED,
    "purchase_status": PURCHASE_TO_BUY,
    "quantity_unit": "st",
    "harvest_unit": "kg",
}


def new_plant(data: dict[str, Any]) -> dict[str, Any]:
    """Return a plant dict with all fields present."""
    plant: dict[str, Any] = {
        "id": uuid.uuid4().hex[:12],
        **PLANT_DEFAULTS,
        "year": dt_util.now().year,
        "photos": [],
        "events": [],
        "created": dt_util.now().isoformat(),
    }
    plant.update(clean_plant_input(data))
    return plant


def new_seed(data: dict[str, Any]) -> dict[str, Any]:
    """Return a seed (variety) dict with all fields present."""
    seed: dict[str, Any] = {
        "id": uuid.uuid4().hex[:12],
        **{key: ("" if kind == "text" else None) for key, kind in SEED_FIELDS.items()},
        "journal": [],
        "created": dt_util.now().isoformat(),
    }
    seed.update(clean_input(data, SEED_FIELDS))
    return seed


def expected_dates(plant: dict[str, Any], seed: dict[str, Any] | None) -> dict[str, Any]:
    """Work out expected emergence and harvest from the variety's times."""
    out: dict[str, Any] = {
        "expected_emergence_from": None,
        "expected_emergence_to": None,
        "expected_harvest": plant.get("expected_harvest_date"),
    }
    if not seed:
        return out
    sown = parse_date(plant.get("sown_date"))
    gmin, gmax = seed.get("germination_days_min"), seed.get("germination_days_max")
    if sown and not plant.get("emerged_date") and (gmin or gmax):
        out["expected_emergence_from"] = (sown + timedelta(days=gmin or gmax)).isoformat()
        out["expected_emergence_to"] = (sown + timedelta(days=gmax or gmin)).isoformat()
    days = seed.get("days_to_maturity")
    if days and not out["expected_harvest"]:
        start = (
            parse_date(plant.get("planted_date"))
            if seed.get("maturity_from") == "plant"
            else sown
        )
        if start:
            out["expected_harvest"] = (start + timedelta(days=days)).isoformat()
    return out


def guess_year(plant: dict[str, Any]) -> int:
    """Pick a season for plants saved before seasons existed."""
    for key in ("sown_date", "planted_date", "planned_sow_date", "created"):
        if parsed := parse_date(plant.get(key)):
            return parsed.year
    return dt_util.now().year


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
        for plant in self.plants.values():
            plant.setdefault("year", guess_year(plant))
            plant.setdefault("events", [])
            for key, value in PLANT_DEFAULTS.items():
                plant.setdefault(key, value)
        self.seeds: dict[str, dict[str, Any]] = {s["id"]: s for s in data.get("seeds", [])}
        for seed in self.seeds.values():
            seed.setdefault("journal", [])
        self.maps: list[dict[str, Any]] = data.get("maps", [])
        self.settings = data.get("settings") or {
            "categories": list(DEFAULT_CATEGORIES),
            "locations": list(DEFAULT_LOCATIONS),
            "shops": list(DEFAULT_SHOPS),
        }

    def _data(self) -> dict[str, Any]:
        return {
            "plants": list(self.plants.values()),
            "settings": self.settings,
            "maps": self.maps,
            "seeds": list(self.seeds.values()),
        }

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
            plants.append(
                {
                    **plant,
                    "next_watering": nxt.isoformat() if nxt else None,
                    **expected_dates(plant, self.seeds.get(plant.get("variety_id") or "")),
                }
            )
        plants.sort(key=lambda p: (p.get("category") or "~", p.get("name", "").lower()))
        seeds = sorted(
            self.seeds.values(),
            key=lambda s: (s.get("category") or "~", s["name"].lower(), s["variety"].lower()),
        )
        return {
            "version": VERSION,
            "plants": plants,
            "settings": self.settings,
            "maps": self.maps,
            "seeds": seeds,
        }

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

    async def async_copy(self, plant_id: str, year: int) -> dict[str, Any]:
        """Plan the same plant again for another season."""
        source = self.plants[plant_id]
        data = {key: source.get(key) for key in COPY_FIELDS}
        data["year"] = year
        data["status"] = STATUS_PLANNED
        data["purchase_status"] = PURCHASE_TO_BUY
        old = parse_date(source.get("planned_sow_date")) or parse_date(
            source.get("sown_date")
        )
        if old is not None:
            try:
                data["planned_sow_date"] = old.replace(year=old.year + year - source["year"])
            except ValueError:  # 29 February
                data["planned_sow_date"] = old.replace(
                    year=old.year + year - source["year"], day=28
                )
        return await self.async_create(data)

    # ----------------------------------------------------------- maps

    def get_map(self, map_id: str) -> dict[str, Any] | None:
        """Return a map by id."""
        return next((m for m in self.maps if m["id"] == map_id), None)

    async def async_save_map(self, map_id: str | None, data: dict[str, Any]) -> dict[str, Any]:
        """Create a map or update its name and areas."""
        if map_id:
            garden_map = self.get_map(map_id)
            if garden_map is None:
                raise KeyError(map_id)
        else:
            garden_map = {"id": uuid.uuid4().hex[:12], "name": "", "image": None, "areas": []}
            self.maps.append(garden_map)
        if "name" in data:
            garden_map["name"] = str(data["name"] or "").strip() or "Karta"
        if "areas" in data:
            areas = []
            for area in data["areas"]:
                points = [
                    [min(max(float(x), 0.0), 1.0), min(max(float(y), 0.0), 1.0)]
                    for x, y in area.get("points", [])
                ]
                location = str(area.get("location") or "").strip()
                if len(points) < 3 or not location:
                    continue
                try:
                    rows = int(area.get("rows") or 0)
                except (TypeError, ValueError):
                    rows = 0
                areas.append(
                    {
                        "id": area.get("id") or uuid.uuid4().hex[:8],
                        "location": location,
                        "points": points,
                        "rows": max(0, min(rows, 50)),
                        "row_direction": 1 if area.get("row_direction") else 0,
                    }
                )
                if location not in self.settings.setdefault("locations", []):
                    self.settings["locations"].append(location)
            garden_map["areas"] = areas
        await self._async_changed()
        return garden_map

    async def async_set_map_image(self, map_id: str, image: str) -> None:
        """Set the background image of a map."""
        self.get_map(map_id)["image"] = image
        await self._async_changed()

    async def async_delete_map(self, map_id: str) -> dict[str, Any]:
        """Delete a map."""
        garden_map = self.get_map(map_id)
        self.maps.remove(garden_map)
        await self._async_changed()
        return garden_map

    # ----------------------------------------------------------- events

    async def async_add_event(self, plant_id: str, event: dict[str, Any]) -> dict[str, Any]:
        """Log an event (sown, emerged, weeded...). Fills in dates and status."""
        plant = self.plants[plant_id]
        kind = event.get("type")
        if kind not in EVENT_TYPES:
            raise ValueError(f"Okänd händelse: {kind}")
        day = parse_date(event.get("date")) or dt_util.now().date()
        entry = {
            "id": uuid.uuid4().hex[:8],
            "type": kind,
            "date": day.isoformat(),
            "note": str(event.get("note") or "").strip(),
        }
        plant.setdefault("events", []).append(entry)
        plant["events"].sort(key=lambda e: e["date"])
        field, status = EVENT_TYPES[kind]
        if field and not plant.get(field):
            plant[field] = entry["date"]
        if status and STATUS_ORDER[status] > STATUS_ORDER.get(plant.get("status"), 0):
            plant["status"] = status
        await self._async_changed()
        return entry

    async def async_delete_event(self, plant_id: str, event_id: str) -> None:
        """Remove an event (dates it filled in are kept)."""
        plant = self.plants[plant_id]
        plant["events"] = [e for e in plant.get("events", []) if e["id"] != event_id]
        await self._async_changed()

    # ----------------------------------------------------------- seeds

    async def async_save_seed(self, seed_id: str | None, data: dict[str, Any]) -> dict[str, Any]:
        """Create or update a variety in the seed bank."""
        if seed_id:
            seed = self.seeds[seed_id]
            seed.update(clean_input(data, SEED_FIELDS))
        else:
            seed = new_seed(data)
            self.seeds[seed["id"]] = seed
        if not seed["name"]:
            if not seed_id:
                del self.seeds[seed["id"]]
            raise ValueError("Namn saknas")
        self._remember_choices(seed)
        await self._async_changed()
        return seed

    async def async_save_journal(
        self, seed_id: str, year: int, rating: Any, notes: str
    ) -> list[dict[str, Any]]:
        """Write how a variety did in a given year. Empty entries are removed."""
        seed = self.seeds[seed_id]
        rating = _clean_value("rating", rating)
        notes = str(notes or "").strip()
        journal = [e for e in seed.setdefault("journal", []) if e["year"] != year]
        if rating or notes:
            journal.append({"year": year, "rating": rating, "notes": notes})
        seed["journal"] = sorted(journal, key=lambda e: e["year"], reverse=True)
        await self._async_changed()
        return seed["journal"]

    async def async_delete_seed(self, seed_id: str) -> None:
        """Delete a variety. Plants keep their copied details."""
        self.seeds.pop(seed_id)
        for plant in self.plants.values():
            if plant.get("variety_id") == seed_id:
                plant["variety_id"] = None
        await self._async_changed()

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
            ("sow_location", "locations"),
            ("shop", "shops"),
        ):
            value = plant.get(field)
            if value and value not in self.settings.setdefault(key, []):
                self.settings[key].append(value)
