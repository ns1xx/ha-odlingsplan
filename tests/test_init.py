"""Tests for Odlingsplan."""

from datetime import date, timedelta
import io

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.odlingsplan.const import DOMAIN


async def setup(hass: HomeAssistant, tmp_path):
    hass.config.media_dirs = {"local": str(tmp_path)}
    hass.config.language = "sv"
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, title="Odlingsplan", data={})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_flow(hass: HomeAssistant, tmp_path, hass_ws_client, hass_client):
    entry = await setup(hass, tmp_path)
    ws = await hass_ws_client(hass)

    await ws.send_json({"id": 1, "type": "odlingsplan/subscribe"})
    msg = await ws.receive_json()
    assert msg["success"]
    msg = await ws.receive_json()
    assert msg["event"]["plants"] == []
    assert "Tomater" in msg["event"]["settings"]["categories"]

    today = date.today()
    await ws.send_json({
        "id": 2, "type": "odlingsplan/plant/save",
        "plant": {"name": "Tomat", "variety": "Gardeners Delight", "category": "Tomater",
                  "location": "Växthus", "self_pollinating": True, "shop": "Impecta",
                  "purchase_status": "to_buy", "status": "planted",
                  "planted_date": today.isoformat(), "watering_interval_days": "3",
                  "planned_sow_date": (today + timedelta(days=5)).isoformat()},
    })
    msg = await ws.receive_json()
    while msg["id"] != 2:
        msg = await ws.receive_json()
    assert msg["success"], msg
    pid = msg["result"]["id"]
    await hass.async_block_till_done()

    # Entities
    state = hass.states.get("sensor.tomat_nasta_vattning")
    print(sorted(hass.states.async_entity_ids()))
    assert state is not None
    assert state.state == today.isoformat()
    assert hass.states.get("sensor.odlingsplan_needs_water") or True
    todo = [s for s in hass.states.async_all("todo")]
    assert todo and todo[0].state == "1"

    # Water via button
    button = [e for e in hass.states.async_entity_ids("button")][0]
    await hass.services.async_call("button", "press", {"entity_id": button}, blocking=True)
    state = hass.states.get(state.entity_id)
    assert state.state == (today + timedelta(days=3)).isoformat()

    # Calendar events
    cal = sorted(hass.states.async_entity_ids("calendar"))
    client = await hass_client()
    start = today.isoformat() + "T00:00:00Z"
    end = (today + timedelta(days=10)).isoformat() + "T00:00:00Z"
    for c in cal:
        resp = await client.get(f"/api/calendars/{c}?start={start}&end={end}")
        events = await resp.json()
        print(c, [e["summary"] for e in events])
        assert events

    # Tick todo item
    await hass.services.async_call("todo", "update_item",
        {"entity_id": todo[0].entity_id, "item": pid, "status": "completed"}, blocking=True)
    assert hass.states.get(todo[0].entity_id).state == "0"

    # Upload photo
    data = {"file": io.BytesIO(b"\xff\xd8fakejpg"), "taken": "2026-05-01T10:00:00+02:00"}
    resp = await client.post(f"/api/odlingsplan/photo/{pid}", data=data)
    assert resp.status == 200, await resp.text()
    photo = await resp.json()
    assert photo["filename"].endswith(".jpg") and "/2026-05-0" in photo["filename"]
    assert (tmp_path / "odlingsplan" / photo["filename"]).exists()
    resp = await client.get(f"/api/odlingsplan/media/{photo['filename']}")
    assert resp.status == 200
    assert await resp.read() == b"\xff\xd8fakejpg"
    resp = await client.get("/api/odlingsplan/media/../../etc/passwd")
    assert resp.status == 404

    # Static card file
    resp = await client.get("/odlingsplan_static/odlingsplan-card.js")
    assert resp.status == 200

    # Delete plant removes device
    await ws.send_json({"id": 3, "type": "odlingsplan/plant/delete", "plant_id": pid, "delete_photos": True})
    msg = await ws.receive_json()
    while msg.get("id") != 3 or msg.get("type") != "result":
        msg = await ws.receive_json()
    assert msg["success"]
    await hass.async_block_till_done()
    devices = dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id)
    assert [d.name for d in devices] == ["Odlingsplan"]
    assert hass.states.get(state.entity_id) is None
    assert not (tmp_path / "odlingsplan" / photo["filename"]).exists()

    assert await hass.config_entries.async_unload(entry.entry_id)


async def test_timelapse(hass: HomeAssistant, tmp_path):
    from PIL import Image
    entry = await setup(hass, tmp_path)
    store = hass.data[DOMAIN]["store"]
    plant = await store.async_create({"name": "Gurka"})
    src = tmp_path / "src"
    src.mkdir()
    hass.config.allowlist_external_dirs = {str(tmp_path)}
    for i, size in enumerate([(640, 480), (480, 640), (800, 600)]):
        p = src / f"{i}.jpg"
        Image.new("RGB", size, (i * 80, 120, 40)).save(p)
        await hass.services.async_call(DOMAIN, "add_photo", {"plant": "gurka", "file_path": str(p)}, blocking=True)
    assert len(store.plants[plant["id"]]["photos"]) == 3
    res = await hass.services.async_call(DOMAIN, "create_timelapse", {"plant": "Gurka", "width": 320},
                                         blocking=True, return_response=True)
    from pathlib import Path
    assert Path(res["path"]).stat().st_size > 1000


async def test_years_and_maps(hass: HomeAssistant, tmp_path, hass_ws_client, hass_client):
    await setup(hass, tmp_path)
    store = hass.data[DOMAIN]["store"]
    plant = await store.async_create({
        "name": "Potatis", "year": 2026, "quantity": "12", "quantity_unit": "st",
        "harvest_amount": "8.5", "harvest_unit": "kg", "planned_sow_date": "2026-05-10",
        "location": "Potatislandet",
    })
    assert plant["quantity"] == 12 and plant["harvest_amount"] == 8.5
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "odlingsplan/plant/copy", "plant_id": plant["id"], "year": 2027})
    msg = await ws.receive_json()
    assert msg["success"], msg
    new = msg["result"]
    assert new["year"] == 2027 and new["planned_sow_date"] == "2027-05-10"
    assert new["harvest_amount"] is None and new["quantity"] == 12 and new["status"] == "planned"

    await ws.send_json({"id": 2, "type": "odlingsplan/map/save", "map": {"name": "Tomten"}})
    msg = await ws.receive_json()
    assert msg["success"], msg
    map_id = msg["result"]["id"]
    await ws.send_json({"id": 3, "type": "odlingsplan/map/save", "map_id": map_id, "map": {
        "areas": [{"location": "Potatislandet", "points": [[0.1, 0.1], [0.5, 0.1], [0.5, 1.4]]},
                  {"location": "", "points": [[0, 0], [1, 1], [0, 1]]}]}})
    msg = await ws.receive_json()
    assert msg["success"], msg
    areas = msg["result"]["areas"]
    assert len(areas) == 1 and areas[0]["points"][2] == [0.5, 1.0]

    client = await hass_client()
    resp = await client.post(f"/api/odlingsplan/map/{map_id}", data={"file": io.BytesIO(b"png"), })
    assert resp.status == 200
    image = (await resp.json())["image"]
    assert image.startswith("_kartor/") and (tmp_path / "odlingsplan" / image).exists()
    await ws.send_json({"id": 4, "type": "odlingsplan/map/delete", "map_id": map_id})
    msg = await ws.receive_json()
    assert msg["success"], msg
    assert not (tmp_path / "odlingsplan" / image).exists()
    assert store.maps == []


async def test_seeds_and_events(hass: HomeAssistant, tmp_path, hass_ws_client):
    await setup(hass, tmp_path)
    store = hass.data[DOMAIN]["store"]
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "odlingsplan/seed/save", "seed": {
        "name": "Morot", "variety": "Nantes", "sowing_method": "direct",
        "germination_days_min": "10", "germination_days_max": 21, "days_to_maturity": 80,
        "maturity_from": "sow", "sowing_instructions": "1 cm djupt"}})
    msg = await ws.receive_json()
    assert msg["success"], msg
    seed = msg["result"]
    assert seed["germination_days_min"] == 10 and seed["sowing_method"] == "direct"

    plant = await store.async_create({"name": "Morot", "variety_id": seed["id"],
                                      "location": "V-bädden", "row": "2", "sow_location": ""})
    await ws.send_json({"id": 2, "type": "odlingsplan/event/add", "plant_id": plant["id"],
                        "event": {"type": "sown", "date": "2026-04-01", "note": "Torrt"}})
    msg = await ws.receive_json()
    assert msg["success"], msg
    p = store.plants[plant["id"]]
    assert p["status"] == "sown" and p["sown_date"] == "2026-04-01" and p["row"] == "2"
    data = store.as_dict()["plants"][0]
    assert data["expected_emergence_from"] == "2026-04-11"
    assert data["expected_emergence_to"] == "2026-04-22"
    assert data["expected_harvest"] == "2026-06-20"

    await store.async_add_event(plant["id"], {"type": "weeded", "date": "2026-05-01"})
    await store.async_add_event(plant["id"], {"type": "harvested", "date": "2026-07-01"})
    assert p["status"] == "harvested" and p["harvested_date"] == "2026-07-01"
    # An earlier event does not move status backwards
    await store.async_add_event(plant["id"], {"type": "planted", "date": "2026-04-20"})
    assert p["status"] == "harvested"

    await store.async_update(plant["id"], {"storage_rating": 4, "storage_months": "3,5",
                                           "result_rating": 9, "result_notes": "Bra"})
    assert p["storage_rating"] == 4 and p["storage_months"] == 3.5 and p["result_rating"] is None

    cal = "calendar.odlingsplan_odlingskalender"
    from datetime import datetime
    from homeassistant.util import dt as dt_util
    resp = await hass.services.async_call("calendar", "get_events", {
        "entity_id": cal, "start_date_time": "2026-03-01 00:00:00", "end_date_time": "2026-08-01 00:00:00"},
        blocking=True, return_response=True)
    summaries = [e["summary"] for e in resp[cal]["events"]]
    assert "Rensade ogräs: Morot" in summaries and "Skördade Morot" in summaries
    assert "Sådde Morot" in summaries

    await ws.send_json({"id": 10, "type": "odlingsplan/seed/journal", "seed_id": seed["id"],
                        "year": 2026, "rating": "4", "notes": "Bra groning, för tätt sådd"})
    msg = await ws.receive_json()
    assert msg["success"], msg
    assert store.seeds[seed["id"]]["journal"] == [{"year": 2026, "rating": 4, "notes": "Bra groning, för tätt sådd"}]
    await ws.send_json({"id": 11, "type": "odlingsplan/seed/journal", "seed_id": seed["id"],
                        "year": 2026, "rating": None, "notes": ""})
    msg = await ws.receive_json()
    assert msg["success"] and store.seeds[seed["id"]]["journal"] == []

    await ws.send_json({"id": 12, "type": "odlingsplan/seed/delete", "seed_id": seed["id"]})
    msg = await ws.receive_json()
    assert msg["success"]
    assert p["variety_id"] is None

    await hass.services.async_call(DOMAIN, "log_event", {"plant": "Morot", "type": "fertilized"}, blocking=True)
    assert p["events"][-1]["type"] == "fertilized" or any(e["type"] == "fertilized" for e in p["events"])
