"""Constants for Odlingsplan."""

from __future__ import annotations

DOMAIN = "odlingsplan"
NAME = "Odlingsplan"
VERSION = "0.4.1"

STORAGE_KEY = DOMAIN
STORAGE_VERSION = 1

# Folder under the "local" media dir (/media on HA OS) where photos are kept.
MEDIA_SUBDIR = "odlingsplan"

CARD_URL = "/odlingsplan_static"
CARD_FILE = "odlingsplan-card.js"
PANEL_URL_PATH = "odlingsplan"

STATUS_PLANNED = "planned"
STATUS_SOWN = "sown"
STATUS_PLANTED = "planted"
STATUS_HARVESTED = "harvested"
STATUSES = [STATUS_PLANNED, STATUS_SOWN, STATUS_PLANTED, STATUS_HARVESTED]
# Plants in these statuses are growing and need water.
ACTIVE_STATUSES = [STATUS_SOWN, STATUS_PLANTED]

PURCHASE_TO_BUY = "to_buy"
PURCHASE_BOUGHT = "bought"
PURCHASE_NOT_NEEDED = "not_needed"
PURCHASE_STATUSES = [PURCHASE_TO_BUY, PURCHASE_BOUGHT, PURCHASE_NOT_NEEDED]

DEFAULT_CATEGORIES = [
    "Tomater",
    "Gurkväxter",
    "Kål",
    "Rotfrukter",
    "Lök",
    "Baljväxter",
    "Bladgrönt",
    "Paprika & chili",
    "Örter",
    "Bär & frukt",
    "Blommor",
]
DEFAULT_LOCATIONS = ["Växthus", "Pallkrage 1", "Kruka", "Inomhus (förkultur)"]
DEFAULT_SHOPS = ["Impecta", "Runåbergs", "Plantagen", "Blomsterlandet", "Egna frön"]

SIGNAL_UPDATED = f"{DOMAIN}_updated"
