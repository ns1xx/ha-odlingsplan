# Odlingsplan för Home Assistant

En odlingsplan och kalender för trädgården, direkt i Home Assistant.

## Det här ingår

- **Plantor** med namn, sort, kategori, plats, självpollinerande (ja/nej/vet ej) och anteckningar.
- **Status**: planerad, sådd, utplanterad eller skördad, med datum för planerad sådd, sådd, utplantering och förväntad skörd.
- **Inköp**: var du köper fröer/plantor och om de ska köpas, är köpta eller inte behövs.
- **Vattningsschema**: vattna var X dag, med "Vattnat"-knapp och påminnelser.
- **Bilder** per planta, sparade med datum i `/media/odlingsplan/<planta>/`, och en knapp som gör en **timelapse** (mp4).
- **Säsonger**: varje planta hör till ett år. Byt år överst, och tryck "Odla igen <nästa år>" för att planera samma planta nästa säsong.
- **Mängd och skörd**: hur mycket du odlar (t.ex. 12 plantor, 3 m², 2 rader) och hur mycket du skördade (t.ex. 4,5 kg).
- **Historik**: tabell per år med vad som odlades var, hur mycket och total skörd.
- **Karta**: ladda upp en flyg- eller satellitbild av tomten, rita ut odlingsplatserna och se vad som odlas var, år för år. Klicka på ett område för att se plantorna där, tidigare års odlingar (bra för växtföljd) och lägga till en ny planta på platsen.
- **Sidopanel** "Odlingsplan" och ett **kort** (`custom:odlingsplan-card`) för dina dashboards.

### Entiteter som skapas

| Entitet | Vad den gör |
|---|---|
| `calendar.odlingsplan_odlingskalender` | Sådd, utplantering och skörd |
| `calendar.odlingsplan_vattningsschema` | Kommande vattningar |
| `todo.odlingsplan_inkopslista` | Inköpslista. Bocka av = köpt |
| `sensor.odlingsplan_att_vattna` | Antal plantor som ska vattnas idag (namnen finns i attributet `plants`) |
| `sensor.odlingsplan_att_kopa` | Antal saker att köpa, grupperade per butik |
| `sensor.<planta>_nasta_vattning` | Datum för nästa vattning, per planta |
| `sensor.<planta>_status` | Status och alla uppgifter om plantan som attribut |
| `button.<planta>_vattnad` | Tryck för att logga vattning idag |

Varje planta blir en egen enhet, så du kan lägga den i ett område.

### Tjänster

- `odlingsplan.water`: logga vattning (`plant`: namn eller id, valfritt `date`).
- `odlingsplan.add_photo`: kopiera en bild från disk till plantan, t.ex. en kamerabild.
- `odlingsplan.create_timelapse`: gör en mp4 av plantans bilder (`fps`, `width`).
- `odlingsplan.set_status`: ändra status eller köpstatus.

## Installation

### Med HACS / Marketplace

HACS kan bara installera från **publika** GitHub-repon.

1. HACS (eller Marketplace) → menyn med tre prickar → **Custom repositories**.
2. Lägg till `https://github.com/ns1xx/ha-odlingsplan` med typen **Integration**.
3. Sök efter **Odlingsplan**, installera och starta om Home Assistant.

### Manuellt (fungerar även med privat repo)

1. Ladda ner repot som zip från GitHub.
2. Kopiera mappen `custom_components/odlingsplan` till `/config/custom_components/odlingsplan`
   (t.ex. med tillägget *Samba share* eller *Studio Code Server*).
3. Starta om Home Assistant.

### Aktivera

**Inställningar → Enheter och tjänster → Lägg till integration → Odlingsplan.**
Sedan dyker *Odlingsplan* upp i sidomenyn. Kortet lägger du till på en dashboard med:

```yaml
type: custom:odlingsplan-card
title: Odlingsplan
tab: plants   # eller water, buy, settings
```

Kortet laddas automatiskt. Om det inte syns direkt: ladda om sidan (rensa cache i appen).

## Rita ut odlingsplatser på kartan

1. Öppna fliken **Karta** och tryck **Skapa karta**.
2. Tryck **Ladda upp bild** och välj din satellitbild (jpg, png eller webp).
3. Tryck **Rita odlingsplats**, klicka ut hörnen runt en bädd och tryck **Klar**.
4. Skriv platsens namn, t.ex. "Pallkrage 1", och tryck **Spara**.

Plantor kopplas till ett område genom fältet **Plats**, så använd samma namn. Du kan ha flera kartor, t.ex. en för tomten och en för växthuset.

## Exempel: automationer

Påminnelse varje morgon om det finns något att vattna:

```yaml
alias: Påminn om vattning
triggers:
  - trigger: time
    at: "07:30:00"
conditions:
  - condition: numeric_state
    entity_id: sensor.odlingsplan_att_vattna
    above: 0
actions:
  - action: notify.mobile_app_din_telefon
    data:
      title: Dags att vattna 💧
      message: "{{ state_attr('sensor.odlingsplan_att_vattna', 'plants') | join(', ') }}"
```

Daglig bild från en kamera, för timelapse:

```yaml
alias: Daglig bild på tomaterna
triggers:
  - trigger: time
    at: "12:00:00"
actions:
  - action: camera.snapshot
    target:
      entity_id: camera.vaxthus
    data:
      filename: /media/snapshots/tomat.jpg
  - action: odlingsplan.add_photo
    data:
      plant: Tomat
      file_path: /media/snapshots/tomat.jpg
```

## Data

- Plantor och inställningar: `/config/.storage/odlingsplan` (följer med i Home Assistants backup).
- Bilder och timelapse-filmer: `/media/odlingsplan/`, kartbilder i `/media/odlingsplan/_kartor/`. Kontrollera att media-mappen ingår i din backup.

## Utveckling

```bash
pip install -r requirements_test.txt
pytest
```
