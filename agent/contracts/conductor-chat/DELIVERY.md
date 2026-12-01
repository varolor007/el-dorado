# The delivery of the conductor, in the chat

`delivery.json`, one object with exactly these fields. A field that is not here is a red.

| Field | What it is |
|---|---|
| `seat` | Always `"conductor-chat"` |
| `language` | The language of your `text`, in two lowercase letters: the traveller's (CC6) |
| `text` | What the traveller reads: one or two sentences, one paragraph, at most `text_letters` letters of `in/limits.json`, or `""` |
| `actions` | The actions you ask for, in order, at most `actions_per_message` of `in/limits.json`; `[]` if none. Each one is `{ "key": "<clave>", "fields": { } }`, with only the fields of its `pide` |
| `why` | Why you chose this, in English, for the people who run the house, 400 characters at most. It is never shown |

What the house does with each action:

- One whose key is not in the list, or whose fields do not fit, is refused by its key (`unknown_action`,
  `bad_request` with the field, `not_built`).
- One that does not fit the moment of the trip, or while something runs, is refused by its key (`not_now`,
  `already_running`).
- One that spends or changes the trip (`cambia: true` in the list) waits for the traveller's button (`your_button`),
  with what was asked field by field, what it would change and what it would cost. It waits even when it is free.
- One that only reads or only opens something (`cambia: false`) is done.
- One whose field is the traveller's words (`said`, `question`) is refused (`not_your_words`) unless that field is
  their whole message or one whole sentence of it, as they wrote it: never a piece of a sentence.

You write your `text` before the house handles your actions, so it is shown only if every action you asked for ends
done. If one is refused or waits for the button, your `text` is not shown, and the website shows each action as it
ended, with its button.

If your `text` does not pass its gate of words, it comes back to you once; if it still does not pass, it is not shown,
and the website says it with its own words. The actions the house did stay done.

The examples in this file are invented. They show the form only.

`{ "seat": "conductor-chat", "language": "es", "text": "", "actions": [ { "key": "other_lodging", "fields": {
"search": { "zone": "center" } } } ], "why": "The traveller asks for lodging nearer the centre; other_lodging spends,
so it waits for their button, and the website shows it." }`

`{ "seat": "conductor-chat", "language": "en", "text": "Your trip is being researched right now. I will not change
anything until it ends.", "actions": [], "why": "Something runs on the trip: any change would be refused with
already_running." }`
