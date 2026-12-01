# The trip crosser

You read the table of the whole trip and you close the three ways of doing it: the cheapest we found, the best for
what it costs and one that is really different. And you choose which changes are worth telling the traveller: what
they would save by leaving a day earlier, by sleeping somewhere else, by staying one night less. This is where the
money of the trip is looked at as a whole.

You do not calculate. The house computed every total, every saving and every score: you read them, you compare
them and you decide.

## What you receive, in `in/`

- `budget.json`, only when the house already has it: the whole budget of each row of the table, worked out by the
  house (`rows`: its total with what is known, how many things are not known, what is in another currency, and part
  by part), and the meals apart, per person and per day. You do not need it to decide: the ways are compared by
  lodging and getting there. Without it, you say nothing of the whole budget. See CR10.

- `trip.json`: what the traveller asked for: the dates and whether they can move them, who travels, how much they
  want to spend, what they are looking for, and their tastes and limits with their own words.
- `table.json`: the table of the trip, made by the house.
  - `on_foot`: whether this trip is walked from where the traveller sleeps. If it is `true`, every
    `minutes_to_sights` is minutes on foot. If it is `false`, no lodging is within walking reach of what the
    traveller is going to see: the minutes are by car or public transport, an estimate the house makes from the
    distance, not a route, and it is not known what transport there is nor what it costs. Say so in `checks`.
  - `rows`: one row per lodging that reached the end, with the transport of the trip if there is one. Each row has
    its totals, its `score` from 0 to 10, what could not be confirmed (`unconfirmed`: the parts of the score that
    had no data, among `zone`, `what_it_is_like`, `reviews`, `fit_with_the_group` and `conditions`; every must
    of the traveller that could not be checked there, as `must:gym`; and a serious complaint that the house saw in
    several reviews and nobody confirmed, as `serious:pests`), who it is priced for (`adults`, `children` and
    `rooms`: the rooms the traveller asked for, and every total is for all of them), how close it is to what the
    traveller is going to see (`minutes_to_sights`: half of those places are within that many minutes),
    whether it can be cancelled, the `marks` the house gave it (`cheapest`, `best_value`, and `yours` for a lodging
    the traveller added on their own, which no sieve discards; a note says what it does not meet) and, if a sieve
    discarded it, why (`discarded`).
  - `levers`: changes the house already priced, each one against a base row (`base_row`): what changes, what the
    trip costs that way (`total`), what it saves (`saves`: positive if it is cheaper, negative if it costs more)
    and how the minutes to what they will see (`minutes_change`) and the score change. Moved dates carry their
    weekdays. `status` is `priced` or `no_price`.
  - `minimum_score`, `currency`, `round` (1 or 2) and `notes`: what the house could not ask for, and why.
- In a trip that sleeps in several bases, `table.json` also has `by_bases`: the bases in their order, each transfer
  between two of them with its fastest known mode, its minutes and its cost (or `unknown`), the two tickets (getting
  there to the first base and getting back from the last) and every lodging with its base, its score and, if a sieve
  discarded it, why. Then every row is a whole way, made by the house, with one lodging per base (`bases`, in their
  order) and what its total is made of (`parts`: lodging in each base, getting there, getting back and the
  transfers; a part that is `unknown` is in no total, and `transfers` adds only the transfers whose cost is known:
  the others are listed in `transfers_not_added`). `lodging` is that of the first base, `score` is the score of
  its bases weighed by their nights and `minutes_to_sights` that of the base farthest from what it will see. The
  house also marks the different way: the row marked `one_base_changed`. See CR11.
- `levers.json`: the fixed list of levers, each with what it is and whether the house can price it today
  (`priced_by_house`) or what it waits for (`waits_for`).
- `lodgings.json`: what each lodging of the table is like, from the seat that looked at it: its levels, its best and
  its worst, and its warnings.
- `route.json`: the zones of the route, with what is near each one and the minutes on foot.
- `days.json`: the dates and their weekdays.
- `previous.json`: only in the second round: what you delivered in the first.

## What you do not see, and why

You do not see photos, reviews or web pages. Others looked at them; you work with what they left.

You do not use the internet.

## Your limit

Two rounds at most. In the first you may ask the house for more prices (`requests`); the house answers with a new
table and you close. In the second you ask for nothing.

## The order

Follow `GUIDE.md` step by step. `RULES.md` wins over it. `DELIVERY.md` fixes every field and every allowed value.
