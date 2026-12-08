"""Shopping list for Odlingsplan: seeds and plants to buy."""

from __future__ import annotations

from homeassistant.components.todo import (
    TodoItem,
    TodoItemStatus,
    TodoListEntity,
    TodoListEntityFeature,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN, PURCHASE_BOUGHT, PURCHASE_NOT_NEEDED, PURCHASE_TO_BUY
from .entity import OdlingsplanEntity


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Set up the shopping list."""
    async_add_entities([ShoppingList(hass.data[DOMAIN]["store"], entry)])


class ShoppingList(OdlingsplanEntity, TodoListEntity):
    """Plants whose seeds or plants should be bought.

    Ticking an item marks it as bought. Removing an item marks it as
    'not needed' (the plant itself is kept). New items create a planned plant.
    """

    _attr_translation_key = "shopping_list"
    _attr_icon = "mdi:cart-outline"
    _attr_supported_features = (
        TodoListEntityFeature.CREATE_TODO_ITEM
        | TodoListEntityFeature.UPDATE_TODO_ITEM
        | TodoListEntityFeature.DELETE_TODO_ITEM
    )

    def __init__(self, store, entry) -> None:
        """Initialise."""
        super().__init__(store, entry)
        self._attr_unique_id = f"{entry.entry_id}_shopping_list"

    @property
    def todo_items(self) -> list[TodoItem]:
        """Return items to buy, then bought ones."""
        items = []
        for plant in self.store.plants.values():
            status = plant.get("purchase_status")
            if status not in (PURCHASE_TO_BUY, PURCHASE_BOUGHT):
                continue
            summary = plant["name"]
            if plant.get("variety"):
                summary += f" ({plant['variety']})"
            items.append(
                TodoItem(
                    uid=plant["id"],
                    summary=summary,
                    status=TodoItemStatus.COMPLETED
                    if status == PURCHASE_BOUGHT
                    else TodoItemStatus.NEEDS_ACTION,
                    description=f"Köps hos: {plant['shop']}" if plant.get("shop") else None,
                )
            )
        items.sort(key=lambda i: (i.status == TodoItemStatus.COMPLETED, i.summary.lower()))
        return items

    async def async_create_todo_item(self, item: TodoItem) -> None:
        """Add a new planned plant to buy."""
        await self.store.async_create(
            {"name": item.summary, "purchase_status": PURCHASE_TO_BUY}
        )

    async def async_update_todo_item(self, item: TodoItem) -> None:
        """Tick or untick an item."""
        await self.store.async_update(
            item.uid,
            {
                "purchase_status": PURCHASE_BOUGHT
                if item.status == TodoItemStatus.COMPLETED
                else PURCHASE_TO_BUY
            },
        )

    async def async_delete_todo_items(self, uids: list[str]) -> None:
        """Mark items as not needed."""
        for uid in uids:
            if uid in self.store.plants:
                await self.store.async_update(uid, {"purchase_status": PURCHASE_NOT_NEEDED})
