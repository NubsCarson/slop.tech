# Prices

The arithmetic of a bill, used by the wallet in [billing](./index.md): when a
meter reads what was used, what a reading costs, how its line splits, and
which alert a spend has reached.
Money is whole cents. Why: [PRD, Pricing](../product/prd.md#pricing).

## Arithmetic of a bill

### Usage costs what the provider charged plus 20%, rounded down to the cent

Usage is building (builds and previews), production, metered inference on
VibeCloud's key, or inference on the user's own subscription or key, which
costs nothing. Each line shows both
parts: $20.00 of Postgres is $20.00 and $4.00.

```quint
type Meter = Building | Production | MeteredInference | OwnInference
pure val markupPercent = 20
pure val costValues = Set(0, 3, 100, 480, 2000)

pure def markup(cost: int, meter: Meter): int =
  if (meter == OwnInference or cost <= 0) 0 else cost * markupPercent / 100
pure def price(cost: int, meter: Meter): int =
  if (meter == OwnInference or cost <= 0) 0 else cost + markup(cost, meter)

pure def lawPriceIsCostPlusTwentyPercent(cost: int, meter: Meter): bool =
  val paid = price(cost, meter)
  (cost > 0 and meter != OwnInference) implies
    (paid == cost + markup(cost, meter) and paid >= cost and
     paid * 100 <= cost * (100 + markupPercent) and paid * 100 > cost * (100 + markupPercent) - 100)
```

### A meter reads its cost every hour in steps of 5 cents, so each reading's markup is exactly 20%

A meter adds up what the provider charges as it is used, in millionths of a
cent: a 4 vCPU machine at $0.036 an hour adds 1,000 a second. Once an hour
it reads what it has added up in whole steps of 5 cents, the least amount
whose 20% is a whole cent, and carries the rest into the next hour. At the
end of the month, and when its resource ends, it reads every whole cent
left, with that reading's markup rounded down; the fraction of a cent left
is never charged. A line of the bill is one reading; the month's row for a
meter is the sum of its readings, so the row's markup is 20% of the row's
provider price, rounded down to the cent.

Example: the machine above, awake all of a 30-day month, adds 3.6 cents an
hour. After the first hour nothing is read and 3.6 cents is carried; after
the second, 5 cents is read with 1 cent of markup and 2.2 cents is carried.
The month's row is $25.92 and $5.18. Rounding each hour's 3.6 cents to 3
cents and its markup to 0 instead would earn no markup at all.

```quint
pure val microPerCent = 1000000
pure val readingStep = 100 / markupPercent
pure val accruedValues = Set(0, 999999, 3600000, 4999999, 7200000, 2592000000)
pure val lastHourValues = Set(0, 1000, 3600000, 37000000)

pure def hourlyReading(accrued: int): int =
  if (accrued <= 0) 0 else accrued / microPerCent / readingStep * readingStep
pure def finalReading(accrued: int): int =
  if (accrued <= 0) 0 else accrued / microPerCent
pure def carried(accrued: int, read: int): int = accrued - read * microPerCent

pure def lawAnHourlyReadingIsWholeStepsAndCarriesTheRest(accrued: int, meter: Meter): bool =
  val read = hourlyReading(accrued)
  accrued >= 0 implies
    (read >= 0 and read % readingStep == 0 and 0 <= carried(accrued, read) and
     carried(accrued, read) < readingStep * microPerCent and
     (meter != OwnInference implies markup(read, meter) * 100 == read * markupPercent))
pure def lawAMonthsRowEarnsTwentyPercentRoundedDown(accrued: int, lastHour: int, meter: Meter): bool =
  val hourly = hourlyReading(accrued)
  val left = carried(accrued, hourly) + lastHour
  val closing = finalReading(left)
  (accrued >= 0 and lastHour >= 0) implies
    (hourly + closing == (accrued + lastHour) / microPerCent and 0 <= carried(left, closing) and
     carried(left, closing) < microPerCent and
     markup(hourly, meter) + markup(closing, meter) == markup(hourly + closing, meter))
```

### A line of the bill is the provider's price and the markup apart, and never more than the wallet held

A line is one meter reading and what was taken for it. A charge cut short by
an emptying wallet pays the provider's price first, so the markup is what is
given up, and a line's markup is never more than 20% of its provider's price.

```quint
type Line = { provider: int, markup: int }
pure val heldValues = Set(0, 50, 550, 5000)

pure def atMost(a: int, b: int): int = if (a < b) a else b
pure def billLine(cost: int, meter: Meter, held: int): Line =
  val taken = if (held > 0) atMost(price(cost, meter), held) else 0
  val toProvider = atMost(taken, price(cost, meter) - markup(cost, meter))
  { provider: toProvider, markup: taken - toProvider }

pure def lawALineIsTheProvidersPriceThenTheMarkup(cost: int, meter: Meter, held: int): bool =
  val shown = billLine(cost, meter, held)
  0 <= shown.provider and (shown.provider > 0 implies shown.provider <= cost) and
  0 <= shown.markup and shown.markup <= markup(cost, meter) and
  (shown.markup > 0 implies shown.provider == cost) and shown.markup * 100 <= shown.provider * markupPercent and
  (held >= 0 implies shown.provider + shown.markup == atMost(price(cost, meter), held))
```

### An alert is due at 50%, 80% and 100% of a cap, and its level never falls as spend grows

```quint
pure val spentValues = Set(0, 250, 400, 500, 2600)
pure val moreValues = Set(0, 1, 150, 2000)
pure val capValues = Set(0, 100, 500, 2000, 5000)

pure def alertLevel(spent: int, cap: int): int =
  if (spent >= cap) 100 else if (spent * 5 >= cap * 4) 80 else if (spent * 2 >= cap) 50 else 0

pure def lawAlertsFollowSpend(spent: int, more: int, cap: int): bool =
  ((alertLevel(spent, cap) == 100) iff (spent >= cap)) and
  (more >= 0 implies alertLevel(spent + more, cap) >= alertLevel(spent, cap))
```
