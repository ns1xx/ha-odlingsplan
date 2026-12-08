"""Buttons for Odlingsplan: one 'Watered' button per plant."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .entity import PlantEntity, setup_plant_entities


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Set up buttons."""
    store = hass.data[DOMAIN]["store"]
    setup_plant_entities(
        hass, entry, store, async_add_entities, lambda pid: [WateredButton(store, entry, pid)]
    )


class WateredButton(PlantEntity, ButtonEntity):
    """Press to log that the plant was watered today."""

    _attr_translation_key = "watered"
    _attr_icon = "mdi:water"

    def __init__(self, store, entry, plant_id) -> None:
        """Initialise."""
        super().__init__(store, entry, plant_id)
        self._attr_unique_id = f"{plant_id}_watered"

    async def async_press(self) -> None:
        """Log a watering."""
        await self.store.async_water(self.plant_id)
