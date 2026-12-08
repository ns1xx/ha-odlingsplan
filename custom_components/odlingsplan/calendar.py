"""Calendar for Odlingsplan: sowing, planting, harvest and watering."""

from __future__ import annotations

from datetime import date, datetime, timedelta

from homeassistant.components.calendar import CalendarEntity, CalendarEvent
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .entity import OdlingsplanEntity
from .store import next_watering, parse_date

# How far ahead watering events are generated.
WATERING_HORIZON_DAYS = 120

DATE_EVENTS = (
    ("planned_sow_date", "Så {name}", "planned"),
    ("sown_date", "Sådde {name}", None),
    ("planted_date", "Planterade ut {name}", None),
    ("expected_harvest_date", "Skörd: {name}", None),
)


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Set up the calendars."""
    store = hass.data[DOMAIN]["store"]
    async_add_entities(
        [
            OdlingsplanCalendar(store, entry, watering=False),
            OdlingsplanCalendar(store, entry, watering=True),
        ]
    )


def _label(plant: dict) -> str:
    return f"{plant['name']} ({plant['variety']})" if plant.get("variety") else plant["name"]


def _description(plant: dict) -> str:
    parts = [
        f"Kategori: {plant['category']}" if plant.get("category") else "",
        f"Plats: {plant['location']}" if plant.get("location") else "",
        plant.get("notes") or "",
    ]
    return "\n".join(p for p in parts if p)


class OdlingsplanCalendar(OdlingsplanEntity, CalendarEntity):
    """Either the planting calendar or the watering calendar."""

    def __init__(self, store, entry, watering: bool) -> None:
        """Initialise."""
        super().__init__(store, entry)
        self.watering = watering
        self._attr_translation_key = "watering" if watering else "planting"
        self._attr_unique_id = f"{entry.entry_id}_{self._attr_translation_key}"
        self._attr_icon = "mdi:watering-can" if watering else "mdi:calendar-month"

    def _events(self, start: date, end: date) -> list[CalendarEvent]:
        events: list[CalendarEvent] = []
        for plant in self.store.plants.values():
            if self.watering:
                events.extend(self._watering_events(plant, start, end))
                continue
            for field, template, only_status in DATE_EVENTS:
                day = parse_date(plant.get(field))
                if day is None or not start <= day < end:
                    continue
                if only_status and plant.get("status") != only_status:
                    continue
                events.append(
                    CalendarEvent(
                        start=day,
                        end=day + timedelta(days=1),
                        summary=template.format(name=_label(plant)),
                        description=_description(plant),
                        location=plant.get("location") or None,
                        uid=f"{plant['id']}_{field}",
                    )
                )
        events.sort(key=lambda e: (e.start, e.summary))
        return events

    def _watering_events(self, plant: dict, start: date, end: date) -> list[CalendarEvent]:
        day = next_watering(plant)
        interval = plant.get("watering_interval_days")
        if day is None or not interval:
            return []
        today = dt_util.now().date()
        # An overdue watering shows up today.
        day = max(day, today)
        horizon = min(end, today + timedelta(days=WATERING_HORIZON_DAYS))
        out = []
        while day < horizon:
            if day >= start:
                out.append(
                    CalendarEvent(
                        start=day,
                        end=day + timedelta(days=1),
                        summary=f"Vattna {_label(plant)}",
                        description=_description(plant),
                        location=plant.get("location") or None,
                        uid=f"{plant['id']}_water_{day.isoformat()}",
                    )
                )
            day += timedelta(days=interval)
        return out

    @property
    def event(self) -> CalendarEvent | None:
        """Return the current or next event."""
        today = dt_util.now().date()
        events = self._events(today, today + timedelta(days=366))
        return events[0] if events else None

    async def async_get_events(
        self, hass: HomeAssistant, start_date: datetime, end_date: datetime
    ) -> list[CalendarEvent]:
        """Return events in a range."""
        start = dt_util.as_local(start_date).date()
        end = dt_util.as_local(end_date).date() + timedelta(days=1)
        return self._events(start, end)
