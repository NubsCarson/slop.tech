# Billing

One organization's wallet and one of its projects, month by month: prepaid
dollars, trial credit, the plan and its included usage, the month's spend and
its caps. Money is whole cents, and a markup is rounded down to the cent; the
arithmetic is in [prices](./prices.md). Why: [PRD, Billing](../product/prd.md#billing).

## Story: Know what everything costs

> As the person paying, I want every charge to be the provider's price plus
> one markup I was shown, so that I can check any line of my bill myself.

### A wallet holds prepaid money, trial credit, the month's spend and its cap

It also holds the usage left in the month's plan, its builders and reviewers
and how many builders the month's plan was paid for, the markup's share of the
spend, one project's spend and cap, whether builds are paused for everyone and
for that project, whether production is up, how long it has been empty,
whether it tops itself up, and a fixed fee with its quoted price.

```quint
import prices.* from "./prices"
type Fee = Unquoted | Quoted | Accepted | Paid
type Wallet = {
  balance: int, trialCredit: int, trialDays: int, included: int, builders: int, reviewers: int, paidFor: int,
  spent: int, markupSpent: int, cap: int, projectSpent: int, projectCap: int, buildsPaused: bool,
  projectPaused: bool, productionUp: bool, emptyHours: int, autoTopUp: bool, fee: Fee, feeCost: int
}
```

### A charge takes its price from trial credit first, then the plan's included usage, then the balance, and never more than the wallet holds

Building is charged only while builds are not paused, for the project too
when the usage is its own; production only while it is up. What an empty
wallet cannot pay is not owed later.

```quint
pure def funds(w: Wallet): int = w.balance + w.trialCredit + w.included

pure def debit(cost: int, meter: Meter, inProject: bool, w: Wallet): Wallet =
  val shown = billLine(cost, meter, funds(w))
  val taken = shown.provider + shown.markup
  val fromTrial = atMost(taken, w.trialCredit)
  val fromPlan = atMost(taken - fromTrial, w.included)
  val creditLeft = w.trialCredit - fromTrial
  reckoned(w.emptyHours, { ...w, trialCredit: creditLeft, trialDays: if (creditLeft == 0) 0 else w.trialDays,
    included: w.included - fromPlan, balance: w.balance - (taken - fromTrial - fromPlan),
    spent: w.spent + taken, markupSpent: w.markupSpent + shown.markup,
    projectSpent: w.projectSpent + (if (inProject) taken else 0) })

pure def canCharge(w: Wallet, cost: int, meter: Meter, inProject: bool): bool =
  cost > 0 and (if (meter == Production) w.productionUp
                else if (inProject) not(w.projectPaused) else not(w.buildsPaused))
pure def charge(w: Wallet, cost: int, meter: Meter, inProject: bool): Wallet = debit(cost, meter, inProject, w)

pure def lawAChargeIsNeverMoreThanItsPrice(w: Wallet, cost: int, meter: Meter, inProject: bool): bool =
  funds(w) - funds(charge(w, cost, meter, inProject)) <= price(cost, meter)
```

### Inference on the user's own subscription or key is charged nothing

It takes nothing from the wallet and adds nothing to the month's spend.

```quint
pure def lawOwnInferenceIsFree(w: Wallet, cost: int, inProject: bool): bool =
  val after = charge(w, cost, OwnInference, inProject)
  (w.trialCredit >= 0 and w.included >= 0) implies
    (after.balance == w.balance and after.trialCredit == w.trialCredit and after.included == w.included and
     after.spent == w.spent and after.markupSpent == w.markupSpent and after.projectSpent == w.projectSpent)
```

### The balance, the trial credit and the month's spend are never negative

```quint
pure def alwaysNothingIsNegative(w: Wallet): bool = w.balance >= 0 and w.trialCredit >= 0 and w.spent >= 0
```

### The month's spend grows by exactly what charges took from the wallet

Only a new month starts it again, at zero.

```quint
pure def stepSpendIsWhatChargesTook(before: Wallet, via: str, after: Wallet): bool =
  if (via == "charge" or via == "chargeFee") after.spent - before.spent == funds(before) - funds(after)
  else if (via == "newMonth") after.spent == 0
  else after.spent == before.spent
```

### Each charge adds its line to the month's spend, and the month's markup is never more than 20% of the provider's price

The wallet keeps the month's total of the markup column of its lines; the
rest of the spend is the provider column.

```quint
pure def lawAChargeAddsItsLineToTheBill(w: Wallet, cost: int, meter: Meter, inProject: bool): bool =
  val shown = billLine(cost, meter, funds(w))
  val after = charge(w, cost, meter, inProject)
  after.spent - w.spent == shown.provider + shown.markup and after.markupSpent - w.markupSpent == shown.markup
pure def alwaysMarkupColumnWithinTwentyPercent(w: Wallet): bool =
  0 <= w.markupSpent and w.markupSpent * 100 <= (w.spent - w.markupSpent) * markupPercent
```

### A fixed fee is charged only after its price was shown and accepted

A fee that runs whether or not anyone uses the app, such as a Postgres
database or a custom domain, is quoted apart from usage before it starts:
the quote is the provider's price for a month, and the wallet keeps it. An
accepted fee is charged that price and its markup, to the project, once a
month and only while production is up. Dropping it ends it: it must be
quoted and accepted again before it is charged again.

```quint
pure def canQuoteFee(w: Wallet, cost: int): bool = w.fee == Unquoted and cost > 0
pure def quoteFee(w: Wallet, cost: int): Wallet = { ...w, fee: Quoted, feeCost: cost }
pure def canAcceptFee(w: Wallet): bool = w.fee == Quoted
pure def acceptFee(w: Wallet): Wallet = { ...w, fee: Accepted }
pure def canDropFee(w: Wallet): bool = w.fee != Unquoted
pure def dropFee(w: Wallet): Wallet = { ...w, fee: Unquoted, feeCost: 0 }
pure def canChargeFee(w: Wallet): bool = w.fee == Accepted and w.productionUp
pure def chargeFee(w: Wallet): Wallet =
  val charged = debit(w.feeCost, Production, true, w)
  { ...charged, fee: Paid }

pure def alwaysAFeeKeepsItsQuotedPrice(w: Wallet): bool = w.feeCost >= 0 and ((w.fee == Unquoted) iff (w.feeCost == 0))
pure def stepFeesAreAcceptedFirst(before: Wallet, via: str, after: Wallet): bool =
  (via == "chargeFee" implies (before.fee == Accepted and after.fee == Paid and
    after.spent - before.spent <= price(before.feeCost, Production))) and
  ((after.fee == Paid and before.fee != Paid) implies via == "chargeFee") and
  ((after.fee == Accepted and before.fee != Accepted) implies
    (before.fee == Quoted or (before.fee == Paid and via == "newMonth"))) and
  (after.feeCost != before.feeCost implies (via == "quoteFee" or via == "dropFee"))

pure def sometimesPayingAnAcceptedFee(w: Wallet): bool = w.fee == Paid and w.projectSpent > 0
```

### The plan is $15 a builder a month and includes $5 of usage for each, and reviewers are free

The month's plan is paid from the balance, in full or not at all, for the
builders the organization has then; builders added later in the month are
paid for from the next. Its included usage never exceeds what was paid for,
and only runs down until the next plan is paid.

```quint
pure val planPrice = 1500
pure val includedPerBuilder = 500
pure val buildersValues = Set(0, 1, 3)
pure val reviewersValues = Set(0, 2)

pure def planFee(builders: int, reviewers: int): int = planPrice * builders
pure def canChangeSeats(w: Wallet, builders: int, reviewers: int): bool =
  builders >= 0 and reviewers >= 0 and (builders != w.builders or reviewers != w.reviewers)
pure def changeSeats(w: Wallet, builders: int, reviewers: int): Wallet =
  { ...w, builders: builders, reviewers: reviewers }
pure def canPayPlan(w: Wallet): bool =
  w.builders > 0 and w.paidFor == 0 and w.balance >= planFee(w.builders, w.reviewers)
pure def payPlan(w: Wallet): Wallet =
  { ...w, balance: w.balance - planFee(w.builders, w.reviewers),
    included: includedPerBuilder * w.builders, paidFor: w.builders }

pure def alwaysIncludedUsageWithinWhatWasPaidFor(w: Wallet): bool =
  w.builders >= 0 and w.reviewers >= 0 and w.paidFor >= 0 and
  0 <= w.included and w.included <= includedPerBuilder * w.paidFor
pure def stepThePlanIsFifteenDollarsABuilder(before: Wallet, via: str, after: Wallet): bool =
  (via == "payPlan" implies (before.balance - after.balance == planPrice * before.builders and
    after.included == includedPerBuilder * before.builders)) and
  (after.included > before.included implies via == "payPlan")

pure def sometimesIncludedUsageSpent(w: Wallet): bool = w.paidFor > 0 and w.included < includedPerBuilder * w.paidFor
pure def sometimesPlanPaidWithReviewers(w: Wallet): bool = w.paidFor > 0 and w.reviewers > 0
```

## Story: Never be surprised by a bill

> As the person paying, I want a monthly cap, alerts on the way to it and a
> wallet that only I or my own setting can refill, so that no bill is ever a
> surprise.

### A top-up is at least $10

```quint
pure val minimumTopUp = 1000
pure val amountValues = Set(500, 1000, 2500)
pure def deposit(amount: int, w: Wallet): Wallet = reckoned(0, { ...w, balance: w.balance + amount })
pure def canTopUp(w: Wallet, amount: int): bool = amount >= minimumTopUp
pure def topUp(w: Wallet, amount: int): Wallet = deposit(amount, w)
```

### Automatic top-up adds $25 when the wallet holds under $5, and only if it is turned on

Trial credit and included usage count as held, so turning it on during the
trial charges nothing until the credit runs down.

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

### The balance goes down only by a charge or the plan, and up only by a top-up

```quint
pure def refills(via: str): bool = via == "topUp" or via == "topUpAutomatically"
pure def stepBalanceMovesOnlyByChargeOrTopUp(before: Wallet, via: str, after: Wallet): bool =
  (after.balance < before.balance implies (via == "charge" or via == "chargeFee" or via == "payPlan")) and
  (after.balance > before.balance implies refills(via))
```

### Every change to the money sets the pauses, production and the hours empty again from what the wallet then holds

```quint
pure val graceHours = 72
pure def reckoned(hours: int, w: Wallet): Wallet =
  val waited = if (funds(w) > 0) 0 else atMost(hours, graceHours)
  val everyone = w.spent >= w.cap or funds(w) == 0
  { ...w, emptyHours: waited, productionUp: funds(w) > 0 or waited < graceHours,
    buildsPaused: everyone, projectPaused: everyone or w.projectSpent >= w.projectCap }
```

### Builds and previews are paused exactly when the month's spend has reached the cap or the wallet is empty

The cap starts at $50. Raising it above the month's spend resumes builds, if
the wallet holds anything. Reaching it leaves production up.

```quint
pure val startingCap = 5000
pure def canChangeCap(w: Wallet, cap: int): bool = cap > 0 and cap != w.cap
pure def changeCap(w: Wallet, cap: int): Wallet = reckoned(w.emptyHours, { ...w, cap: cap })
pure def alwaysPausedAtTheCap(w: Wallet): bool = w.buildsPaused iff (w.spent >= w.cap or funds(w) == 0)
pure def sometimesPausedAtCapWithProductionUp(w: Wallet): bool =
  w.buildsPaused and w.productionUp and w.spent >= w.cap and funds(w) > 0
```

### A project's builds and previews are paused exactly when its own spend has reached its own cap, or everyone's are

A project's cap is monthly too and starts at $50. Its spend is part of the
organization's. Its production stays up as the organization's does.

```quint
pure def canChangeProjectCap(w: Wallet, cap: int): bool = cap > 0 and cap != w.projectCap
pure def changeProjectCap(w: Wallet, cap: int): Wallet = reckoned(w.emptyHours, { ...w, projectCap: cap })
pure def alwaysProjectPausedAtItsCap(w: Wallet): bool =
  0 <= w.projectSpent and w.projectSpent <= w.spent and
  (w.projectPaused iff (w.buildsPaused or w.projectSpent >= w.projectCap))
pure def sometimesProjectPausedWhileOthersBuild(w: Wallet): bool = w.projectPaused and not(w.buildsPaused)
```

### Production stays up until the wallet is empty and for 72 hours after, then stops

```quint
pure val hoursValues = Set(0, 1, 24, 72)
pure def canPassHours(w: Wallet, hours: int): bool = hours > 0 and funds(w) == 0
pure def passHours(w: Wallet, hours: int): Wallet = reckoned(w.emptyHours + hours, w)
pure def alwaysProductionUpThroughGrace(w: Wallet): bool =
  0 <= w.emptyHours and w.emptyHours <= graceHours and
  (funds(w) > 0 implies w.emptyHours == 0) and
  (w.productionUp iff (funds(w) > 0 or w.emptyHours < graceHours))
pure def sometimesProductionStopped(w: Wallet): bool = not(w.productionUp)
```

### A warning is due when the wallet empties and each day after: three before production stops

While the wallet stays empty the warnings due only add up.

```quint
pure def warningsDue(w: Wallet): int = if (funds(w) > 0) 0 else atMost(w.emptyHours / 24 + 1, 3)
pure def alwaysWarnedEachDayOfGrace(w: Wallet): bool =
  (funds(w) == 0 implies warningsDue(w) >= 1) and (not(w.productionUp) implies warningsDue(w) == 3)
pure def stepWarningsAddUpWhileEmpty(before: Wallet, after: Wallet): bool =
  (funds(before) == 0 and funds(after) == 0) implies warningsDue(after) >= warningsDue(before)
pure def sometimesLastWarning(w: Wallet): bool = w.productionUp and warningsDue(w) == 3
```

### A new month clears the spend of the organization and the project, ends the month's plan and its included usage, and makes a paid fee due again

It resumes builds paused at a cap, if the wallet still holds something.

```quint
pure def newMonth(w: Wallet): Wallet =
  reckoned(w.emptyHours, { ...w, spent: 0, markupSpent: 0, projectSpent: 0, included: 0, paidFor: 0,
    fee: if (w.fee == Paid) Accepted else w.fee })
pure def lawANewMonthResumesBuildsPausedAtACap(w: Wallet): bool =
  val fresh = newMonth(w)
  (w.cap > 0 and w.projectCap > 0 and w.balance + w.trialCredit > 0) implies
    (fresh.spent == 0 and fresh.projectSpent == 0 and not(fresh.buildsPaused) and not(fresh.projectPaused))
```

### Only raising a cap, topping up or a new month resumes builds, and only topping up restarts production

```quint
pure def stepOnlyThePayerResumes(before: Wallet, via: str, after: Wallet): bool =
  val lifts = via == "changeCap" or refills(via) or via == "newMonth"
  ((before.buildsPaused and not(after.buildsPaused)) implies lifts) and
  ((before.projectPaused and not(after.projectPaused)) implies (lifts or via == "changeProjectCap")) and
  ((not(before.productionUp) and after.productionUp) implies refills(via))
```

### Alerts go out at 50%, 80% and 100% of the cap, and never go quiet as spend grows

For the organization's cap and for the project's. Only a new month or a
changed cap sets a level back.

```quint
pure def stepAlertsNeverGoQuietWithinAMonth(before: Wallet, via: str, after: Wallet): bool =
  via == "newMonth" or via == "changeCap" or via == "changeProjectCap" or
  (alertLevel(after.spent, after.cap) >= alertLevel(before.spent, before.cap) and
   alertLevel(after.projectSpent, after.projectCap) >= alertLevel(before.projectSpent, before.projectCap))
```

## Story: Try before paying

> As a new builder, I want $5 of usage for 30 days without giving a card, so
> that I can see the product work before I pay for it.

### A new organization starts with $5 of trial credit for 30 days, and nothing paid in

No card is asked for: the balance is zero and automatic top-up is off. It
has one builder, the person who made it, and no plan paid yet.

```quint
pure val trialGrant = 500
pure val trialLength = 30
pure val initial: Wallet = {
  balance: 0, trialCredit: trialGrant, trialDays: trialLength, included: 0, builders: 1, reviewers: 0, paidFor: 0,
  spent: 0, markupSpent: 0, cap: startingCap, projectSpent: 0, projectCap: startingCap, buildsPaused: false,
  projectPaused: false, productionUp: true, emptyHours: 0, autoTopUp: false, fee: Unquoted, feeCost: 0
}
```

### The trial stops when its credit reaches zero or on day 30, whichever comes first

With nothing paid in, builds pause then and production gets its 72 hours.

```quint
pure val daysValues = Set(0, 1, 7, 30)
pure def canPassDays(w: Wallet, days: int): bool = days > 0 and w.trialDays > 0
pure def passDays(w: Wallet, days: int): Wallet =
  val daysLeft = w.trialDays - atMost(days, w.trialDays)
  reckoned(w.emptyHours, { ...w, trialDays: daysLeft, trialCredit: if (daysLeft == 0) 0 else w.trialCredit })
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
