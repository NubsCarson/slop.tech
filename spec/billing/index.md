# Billing

One organization's wallet for one month: prepaid dollars, trial credit, the
month's spend and its cap. Money is whole cents, and a markup is rounded down
to the cent. Why: [PRD, Billing](../product/prd.md#billing).

## Story: Know what everything costs

> As the person paying, I want every charge to be the provider's price plus
> one markup I was shown, so that I can check any line of my bill myself.

### A wallet holds prepaid money, trial credit, the month's spend and its cap

It also knows whether builds are paused, whether production is up, how long
it has been empty, whether it tops itself up, and how far a fixed fee has
got. Usage is building (builds and previews), production, or inference on
the user's own subscription or key.

```quint
type Meter = Building | Production | OwnInference
type Fee = Unquoted | Quoted | Accepted
type Wallet = {
  balance: int, trialCredit: int, trialDays: int, spent: int, cap: int,
  buildsPaused: bool, productionUp: bool, emptyHours: int, autoTopUp: bool, fee: Fee
}
```

### Usage costs what the provider charged plus 20%, rounded down to the cent

Each line shows both parts: $20.00 of Postgres is $20.00 and $4.00.

```quint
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

### Inference on the user's own subscription or key is charged nothing

```quint
pure def lawOwnInferenceIsFree(cost: int): bool = price(cost, OwnInference) == 0 and markup(cost, OwnInference) == 0
```

### A charge takes its price from trial credit first, then the balance, and never more than the wallet holds

Building is charged only while builds are not paused, production only while
it is up. What an empty wallet cannot pay is not owed later.

```quint
pure def atMost(a: int, b: int): int = if (a < b) a else b
pure def funds(w: Wallet): int = w.balance + w.trialCredit

pure def debit(amount: int, w: Wallet): Wallet =
  val taken = atMost(amount, funds(w))
  val fromTrial = atMost(taken, w.trialCredit)
  val creditLeft = w.trialCredit - fromTrial
  val total = w.spent + taken
  { ...w, trialCredit: creditLeft, trialDays: if (creditLeft == 0) 0 else w.trialDays,
    balance: w.balance - (taken - fromTrial), spent: total,
    buildsPaused: total >= w.cap or funds(w) == taken }

pure def canCharge(w: Wallet, cost: int, meter: Meter): bool =
  cost > 0 and (if (meter == Production) w.productionUp else not(w.buildsPaused))
pure def charge(w: Wallet, cost: int, meter: Meter): Wallet = debit(price(cost, meter), w)

pure def lawAChargeIsNeverMoreThanItsPrice(w: Wallet, cost: int, meter: Meter): bool =
  funds(w) - funds(charge(w, cost, meter)) <= price(cost, meter)
```

### The balance, the trial credit and the month's spend are never negative

```quint
pure def alwaysNothingIsNegative(w: Wallet): bool = w.balance >= 0 and w.trialCredit >= 0 and w.spent >= 0
```

### The month's spend grows by exactly what charges took from the wallet

```quint
pure def stepSpendIsWhatChargesTook(before: Wallet, via: str, after: Wallet): bool =
  if (via == "charge" or via == "chargeFee") after.spent - before.spent == funds(before) - funds(after)
  else after.spent == before.spent
```

### A fixed fee is charged only after its price was shown and accepted

A fee that runs whether or not anyone uses the app, such as a Postgres
database or a custom domain, is quoted apart from usage before it starts.

```quint
pure def canQuoteFee(w: Wallet): bool = w.fee == Unquoted
pure def quoteFee(w: Wallet): Wallet = { ...w, fee: Quoted }
pure def canAcceptFee(w: Wallet): bool = w.fee == Quoted
pure def acceptFee(w: Wallet): Wallet = { ...w, fee: Accepted }
pure def canDropFee(w: Wallet): bool = w.fee != Unquoted
pure def dropFee(w: Wallet): Wallet = { ...w, fee: Unquoted }

pure def canChargeFee(w: Wallet, cost: int): bool = w.fee == Accepted and w.productionUp and cost > 0
pure def chargeFee(w: Wallet, cost: int): Wallet = debit(price(cost, Production), w)

pure def stepFeesAreAcceptedFirst(before: Wallet, via: str, after: Wallet): bool =
  (via == "chargeFee" implies before.fee == Accepted) and
  ((after.fee == Accepted and before.fee != Accepted) implies before.fee == Quoted)

pure def sometimesPayingAnAcceptedFee(w: Wallet): bool = w.fee == Accepted and w.spent > 0
```

## Story: Never be surprised by a bill

> As the person paying, I want a monthly cap, alerts on the way to it and a
> wallet that only I or my own setting can refill, so that no bill is ever a
> surprise.

### A top-up is at least $10

```quint
pure val minimumTopUp = 1000
pure val amountValues = Set(500, 1000, 2500)

pure def deposit(amount: int, w: Wallet): Wallet =
  { ...w, balance: w.balance + amount, buildsPaused: w.spent >= w.cap, productionUp: true, emptyHours: 0 }

pure def canTopUp(w: Wallet, amount: int): bool = amount >= minimumTopUp
pure def topUp(w: Wallet, amount: int): Wallet = deposit(amount, w)
```

### Automatic top-up adds $25 when the wallet holds under $5, and only if it is turned on

Trial credit counts as held, so turning it on during the trial charges
nothing until the credit runs down.

```quint
pure val autoTopUpAmount = 2500
pure val autoTopUpBelow = 500

pure def canChooseAutoTopUp(w: Wallet, wanted: bool): bool = w.autoTopUp != wanted
pure def chooseAutoTopUp(w: Wallet, wanted: bool): Wallet = { ...w, autoTopUp: wanted }
pure def canTopUpAutomatically(w: Wallet): bool = w.autoTopUp and funds(w) < autoTopUpBelow
pure def topUpAutomatically(w: Wallet): Wallet = deposit(autoTopUpAmount, w)

pure def leadsToRefilled(w: Wallet, later: Wallet): bool =
  (w.autoTopUp and funds(w) < autoTopUpBelow) implies (funds(later) >= autoTopUpBelow or not(later.autoTopUp))

pure val fair_topUpAutomatically = "weak"
```

### The balance goes down only by a charge and up only by a top-up

```quint
pure def stepBalanceMovesOnlyByChargeOrTopUp(before: Wallet, via: str, after: Wallet): bool =
  (after.balance < before.balance implies (via == "charge" or via == "chargeFee")) and
  (after.balance > before.balance implies (via == "topUp" or via == "topUpAutomatically"))
```

### Builds and previews are paused exactly when the month's spend has reached the cap or the wallet is empty

Raising the cap above the month's spend resumes builds, if the wallet holds
anything. Reaching it leaves production up.

```quint
pure val startingCap = 5000
pure val capValues = Set(0, 500, 2000, 5000)

pure def canChangeCap(w: Wallet, cap: int): bool = cap > 0 and cap != w.cap
pure def changeCap(w: Wallet, cap: int): Wallet =
  { ...w, cap: cap, buildsPaused: w.spent >= cap or funds(w) == 0 }

pure def alwaysPausedAtTheCap(w: Wallet): bool = w.buildsPaused iff (w.spent >= w.cap or funds(w) == 0)

pure def sometimesPausedAtCapWithProductionUp(w: Wallet): bool =
  w.buildsPaused and w.productionUp and w.spent >= w.cap and funds(w) > 0
```

### Production stays up until the wallet is empty and for 72 hours after, then stops

```quint
pure val graceHours = 72
pure val hoursValues = Set(0, 1, 24, 72)

pure def canPassHours(w: Wallet, hours: int): bool = hours > 0 and funds(w) == 0
pure def passHours(w: Wallet, hours: int): Wallet =
  val waited = atMost(w.emptyHours + hours, graceHours)
  { ...w, emptyHours: waited, productionUp: waited < graceHours }

pure def alwaysProductionUpThroughGrace(w: Wallet): bool =
  0 <= w.emptyHours and w.emptyHours <= graceHours and
  (funds(w) > 0 implies w.emptyHours == 0) and
  (w.productionUp iff (funds(w) > 0 or w.emptyHours < graceHours))

pure def sometimesProductionStopped(w: Wallet): bool = not(w.productionUp)
```

### Only raising the cap or topping up resumes builds, and only topping up restarts production

```quint
pure def stepOnlyThePayerResumes(before: Wallet, via: str, after: Wallet): bool =
  ((before.buildsPaused and not(after.buildsPaused)) implies
    (via == "changeCap" or via == "topUp" or via == "topUpAutomatically")) and
  ((not(before.productionUp) and after.productionUp) implies (via == "topUp" or via == "topUpAutomatically"))
```

### Alerts go out at 50%, 80% and 100% of the cap, and never go quiet as spend grows

```quint
pure val spentValues = Set(0, 250, 400, 500, 2600)
pure val moreValues = Set(0, 1, 150, 2000)

pure def alertLevel(spent: int, cap: int): int =
  if (spent >= cap) 100 else if (spent * 5 >= cap * 4) 80 else if (spent * 2 >= cap) 50 else 0

pure def lawAlertsFollowSpend(spent: int, more: int, cap: int): bool =
  ((alertLevel(spent, cap) == 100) iff (spent >= cap)) and
  (more >= 0 implies alertLevel(spent + more, cap) >= alertLevel(spent, cap))
```

## Story: Try before paying

> As a new builder, I want $5 of usage for 30 days without giving a card, so
> that I can see the product work before I pay for it.

### A new organization starts with $5 of trial credit for 30 days, and nothing paid in

No card is asked for: the balance is zero and automatic top-up is off.

```quint
pure val trialGrant = 500
pure val trialLength = 30

pure val initial: Wallet = {
  balance: 0, trialCredit: trialGrant, trialDays: trialLength, spent: 0, cap: startingCap,
  buildsPaused: false, productionUp: true, emptyHours: 0, autoTopUp: false, fee: Unquoted
}
```

### The trial stops when its credit reaches zero or on day 30, whichever comes first

With nothing paid in, builds pause then and production gets its 72 hours.

```quint
pure val daysValues = Set(0, 1, 7, 30)

pure def canPassDays(w: Wallet, days: int): bool = days > 0 and w.trialDays > 0
pure def passDays(w: Wallet, days: int): Wallet =
  val daysLeft = w.trialDays - atMost(days, w.trialDays)
  val creditLeft = if (daysLeft == 0) 0 else w.trialCredit
  { ...w, trialDays: daysLeft, trialCredit: creditLeft,
    buildsPaused: w.spent >= w.cap or w.balance + creditLeft == 0 }

pure def alwaysTrialRunsWhileCreditAndDaysLast(w: Wallet): bool = (w.trialCredit > 0) iff (w.trialDays > 0)

pure def sometimesTrialEndedUnpaid(w: Wallet): bool =
  w.trialDays == 0 and w.balance == 0 and w.buildsPaused and w.productionUp
```

### The trial never holds more than $5 or lasts more than 30 days, and it only runs down

```quint
pure def alwaysTrialWithinItsGrant(w: Wallet): bool =
  w.trialCredit <= trialGrant and 0 <= w.trialDays and w.trialDays <= trialLength

pure def stepTrialOnlyRunsDown(before: Wallet, after: Wallet): bool =
  after.trialCredit <= before.trialCredit and after.trialDays <= before.trialDays
```

### A builder can use the product on trial credit alone

```quint
pure def sometimesBuiltOnTrialAlone(w: Wallet): bool =
  w.spent > 0 and w.trialCredit > 0 and w.balance == 0 and not(w.autoTopUp)
```
