# Prices

The arithmetic of a bill, used by the wallet in [billing](./index.md): how a
meter turns what was used into a day's line, what a line costs, how it
splits, and which alert a spend has reached.
Money is whole cents. Why: [PRD, Pricing](../product/prd.md#pricing).

## Arithmetic of a bill

### Usage costs what the provider charged plus 20%, rounded down to the cent

Usage is building (builds and previews), production, pay-as-you-go
inference on VibeCloud's key (the model's meter MeteredInference), or
inference on the user's own subscription or key, which costs nothing. Each line shows both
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

### A meter's line for a day is what it accrued, rounded down to whole cents, with the fraction carried to its next day

A meter accrues what the provider charges in thousandths of a cent, one
reading at a time: a container second, a request, a minute. A 4 vCPU machine
at $0.036 an hour accrues 1 a second. When a day closes, each meter that
accrued anything gets one line for that day: its provider price is what it
accrued, with the fraction of a cent it carried in from the day before,
rounded down to whole cents, and the fraction left is carried into its next
day. When the resource ends, the fraction left is never charged. So the
lines of a meter add up to what it accrued, rounded down to the cent, and a
line's markup is 20% of its own provider price, rounded down. Until the day
closes, Billing shows the month's running total from what has accrued so
far, to the cent.

Example: the machine above, awake all day, accrues 86,400, or 86.4 cents.
Its first day's line is 86 cents and 17 cents of markup, with 0.4 cents
carried; its second day's 86.8 cents is a line of 86 cents, and its third
day's 87.2 cents one of 87. Over a 30-day month its lines add up to $25.92
and $5.10 of markup, which gives up 8 cents of the $5.18 that 20% would be,
less than a cent a line, and never charges more.

```quint
pure val milliPerCent = 1000
pure val accruedValues = Set(0, 999, 86400, 86800, 2592000)
pure val carriedInValues = Set(0, 400, 999)
pure val nextDayValues = Set(0, 600, 86400)

pure def dayLine(accrued: int): int = if (accrued <= 0) 0 else accrued / milliPerCent
pure def carriedOver(accrued: int): int = if (accrued <= 0) 0 else accrued - dayLine(accrued) * milliPerCent

pure def lawADaysLineIsWhatItAccruedRoundedDown(accrued: int): bool =
  accrued >= 0 implies
    (dayLine(accrued) * milliPerCent + carriedOver(accrued) == accrued and
     0 <= carriedOver(accrued) and carriedOver(accrued) < milliPerCent)
pure def lawAMetersLinesAddUpToWhatItAccrued(carriedIn: int, accrued: int, nextDay: int): bool =
  val first = carriedIn + accrued
  val second = nextDay + carriedOver(first)
  (carriedIn >= 0 and accrued >= 0 and nextDay >= 0) implies
    dayLine(first) + dayLine(second) == (carriedIn + accrued + nextDay) / milliPerCent
```

### A line of the bill is the provider's price and the markup apart, and never more than the wallet held

A line is one meter's day and what was taken for it. A charge cut short by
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
