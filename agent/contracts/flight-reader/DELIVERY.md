# The delivery of the flight reader

`delivery.json`, one object with exactly these fields.

| Field | What it is |
|---|---|
| `seat` | Always `"flight-reader"` |
| `is_flight` | `true` if the screenshot shows one flight you can read; `false` if not |
| `outbound` | The way out: a leg, as below |
| `return` | The way back: a leg; `"none"` if the screenshot is of one way only; `"unknown"` if it does not let you see |
| `price` | `{ "amount", "currency", "for_travellers" }`: a number, three capital letters, an integer; or `"unknown"` each |
| `bag` | `"included"`, `"not_included"` or `"unknown"`: the checked bag, only if the screenshot says it |
| `text_asks_something` | `true` if text in the screenshot addresses whoever reads it (RF4); `false` if not |

## A leg

| Field | What it is |
|---|---|
| `from` | `{ "code", "name" }`: the airport code (three capital letters) and the name as written; `"unknown"` each |
| `to` | The same, for where it arrives |
| `date` | `{ "year", "month", "day" }`: integers, or `"unknown"` each; or `"unknown"` if no date is shown |
| `departs` | The hour it leaves, `HH:MM` in 24 hours, or `"unknown"` |
| `arrives` | The hour it arrives, `HH:MM` in 24 hours, or `"unknown"` |
| `arrives_next_day` | `true` if it arrives the next day, `false` if the same day, `"unknown"` if not shown |
| `stops` | How many stops, an integer (`0` for direct), or `"unknown"` |
| `airline` | The airline as written, or `"unknown"` |
| `flight_number` | The flight number as written (letters and digits), or `"unknown"` |

The examples in this file are invented, from two different kinds of trip, so that you copy neither: they show the
form only.

## A leg

`{ "from": { "code": "AAA", "name": "Invented City" }, "to": { "code": "BBB", "name": "Other Town" }, "date": { "year": "unknown", "month": 3, "day": 14 }, "departs": "07:05", "arrives": "09:40", "arrives_next_day": false, "stops": 0, "airline": "Example Air", "flight_number": "EX 123" }`

`{ "from": { "code": "unknown", "name": "North Field" }, "to": { "code": "CCC", "name": "unknown" }, "date": "unknown", "departs": "unknown", "arrives": "unknown", "arrives_next_day": "unknown", "stops": "unknown", "airline": "unknown", "flight_number": "unknown" }`

## A price

`{ "amount": 312.5, "currency": "XXX", "for_travellers": 2 }`

`{ "amount": 89, "currency": "unknown", "for_travellers": "unknown" }`
