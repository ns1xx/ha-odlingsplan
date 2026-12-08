"""Sensors for Odlingsplan."""

from __future__ import annotations

from datetime import date
from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.util import dt as dt_util

from .const import DOMAIN, PURCHASE_TO_BUY
from .entity import OdlingsplanEntity, PlantEntity, setup_plant_entities
from .store import next_watering


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Set up sensors."""
    store = hass.data[DOMAIN]["store"]
    async_add_entities(
        [NeedsWaterSensor(store, entry), ToBuySensor(store, entry)]
    )
    setup_plant_entities(
        hass,
        entry,
        store,
        async_add_entities,
        lambda pid: [NextWateringSensor(store, entry, pid), StatusSensor(store, entry, pid)],
    )


class NextWateringSensor(PlantEntity, SensorEntity):
    """When a plant should be watered next."""

    _attr_device_class = SensorDeviceClass.DATE
    _attr_translation_key = "next_watering"
    _attr_icon = "mdi:watering-can"

    def __init__(self, store, entry, plant_id) -> None:
        """Initialise."""
        super().__init__(store, entry, plant_id)
        self._attr_unique_id = f"{plant_id}_next_watering"

    @property
    def native_value(self) -> date | None:
        """Return the next watering date."""
        return next_watering(self.plant) if self.plant else None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return extra details."""
        nxt = self.native_value
        return {
            "days_left": (nxt - dt_util.now().date()).days if nxt else None,
            "last_watered": self.plant.get("last_watered"),
            "interval_days": self.plant.get("watering_interval_days"),
        }


class StatusSensor(PlantEntity, SensorEntity):
    """The plant's status and all its details as attributes."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = ["planned", "sown", "planted", "harvested"]
    _attr_translation_key = "status"
    _attr_icon = "mdi:sprout"

    def __init__(self, store, entry, plant_id) -> None:
        """Initialise."""
        super().__init__(store, entry, plant_id)
        self._attr_unique_id = f"{plant_id}_status"

    @property
    def native_value(self) -> str | None:
        """Return the status."""
        return self.plant.get("status")

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return the plant's details."""
        p = self.plant
        return {
            "plant_id": self.plant_id,
            "variety": p.get("variety"),
            "category": p.get("category"),
            "location": p.get("location"),
            "row": p.get("row"),
            "sow_location": p.get("sow_location"),
            "sowing_method": p.get("sowing_method"),
            "self_pollinating": p.get("self_pollinating"),
            "shop": p.get("shop"),
            "purchase_status": p.get("purchase_status"),
            "planned_sow_date": p.get("planned_sow_date"),
            "sown_date": p.get("sown_date"),
            "planted_date": p.get("planted_date"),
            "expected_harvest_date": p.get("expected_harvest_date"),
            "emerged_date": p.get("emerged_date"),
            "harvested_date": p.get("harvested_date"),
            "year": p.get("year"),
            "photo_count": len(p.get("photos", [])),
        }


class NeedsWaterSensor(OdlingsplanEntity, SensorEntity):
    """How many plants need water today (or are overdue)."""

    _attr_translation_key = "needs_water"
    _attr_icon = "mdi:water-alert"
    _attr_native_unit_of_measurement = "st"

    def __init__(self, store, entry) -> None:
        """Initialise."""
        super().__init__(store, entry)
        self._attr_unique_id = f"{entry.entry_id}_needs_water"

    def _due(self) -> list[dict[str, Any]]:
        today = dt_util.now().date()
        return [
            p for p in self.store.plants.values()
            if (nxt := next_watering(p)) is not None and nxt <= today
        ]  # fmt: skip

    @property
    def native_value(self) -> int:
        """Return the number of plants to water."""
        return len(self._due())

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return the names."""
        return {"plants": [p["name"] for p in self._due()]}


class ToBuySensor(OdlingsplanEntity, SensorEntity):
    """How many plants/seeds are left to buy."""

    _attr_translation_key = "to_buy"
    _attr_icon = "mdi:cart"
    _attr_native_unit_of_measurement = "st"

    def __init__(self, store, entry) -> None:
        """Initialise."""
        super().__init__(store, entry)
        self._attr_unique_id = f"{entry.entry_id}_to_buy"

    def _items(self) -> list[dict[str, Any]]:
        return [
            p for p in self.store.plants.values()
            if p.get("purchase_status") == PURCHASE_TO_BUY
        ]  # fmt: skip

    @property
    def native_value(self) -> int:
        """Return the number of items."""
        return len(self._items())

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return names grouped by shop."""
        by_shop: dict[str, list[str]] = {}
        for p in self._items():
            by_shop.setdefault(p.get("shop") or "Okänd butik", []).append(p["name"])
        return {"by_shop": by_shop}
