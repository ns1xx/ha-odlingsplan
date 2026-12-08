"""Shared entity helpers for Odlingsplan."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity import Entity
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN, NAME
from .store import OdlingsplanStore


class OdlingsplanEntity(Entity):
    """Base entity that refreshes when the store changes."""

    _attr_should_poll = False
    _attr_has_entity_name = True

    def __init__(self, store: OdlingsplanStore, entry: ConfigEntry) -> None:
        """Initialise."""
        self.store = store
        self.entry = entry
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name=NAME,
            manufacturer=NAME,
            entry_type=DeviceEntryType.SERVICE,
        )

    async def async_added_to_hass(self) -> None:
        """Listen for changes."""
        self.async_on_remove(self.store.async_add_listener(self._handle_update))

    @callback
    def _handle_update(self) -> None:
        if self.hass is not None and self.entity_id:
            self.async_write_ha_state()


class PlantEntity(OdlingsplanEntity):
    """An entity that belongs to one plant (one device per plant)."""

    def __init__(self, store: OdlingsplanStore, entry: ConfigEntry, plant_id: str) -> None:
        """Initialise."""
        super().__init__(store, entry)
        self.plant_id = plant_id
        plant = self.plant
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, plant_id)},
            name=plant["name"],
            manufacturer=NAME,
            model=plant.get("category") or None,
        )

    @property
    def plant(self) -> dict[str, Any]:
        """Return the plant (empty dict if it was just deleted)."""
        return self.store.plants.get(self.plant_id, {})

    @property
    def available(self) -> bool:
        """Unavailable once the plant is gone."""
        return self.plant_id in self.store.plants


def setup_plant_entities(
    hass: HomeAssistant,
    entry: ConfigEntry,
    store: OdlingsplanStore,
    async_add_entities: AddEntitiesCallback,
    factory: Callable[[str], list[Entity]],
) -> None:
    """Add entities for all plants now, and for new plants later."""
    known: set[str] = set()

    @callback
    def add_new() -> None:
        new_ids = [pid for pid in store.plants if pid not in known]
        known.intersection_update(store.plants)
        if not new_ids:
            return
        known.update(new_ids)
        async_add_entities([e for pid in new_ids for e in factory(pid)])

    add_new()
    entry.async_on_unload(store.async_add_listener(add_new))
