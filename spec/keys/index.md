# Deal keys

One deal key and what it does to one organization's prices: a percent key or
an unlimited key, issued by staff and redeemed by the organization. Money is
whole cents. Why: [PRD, Deal keys](../product/prd.md#deal-keys).

## Story: Redeem a key

> As a builder with a deal key, I want to redeem it and see exactly what it
> takes off, so that I know what I will pay before I use anything.

### A key is a percent key or an unlimited key, with a state and uses left

The organization either holds this key, holds some other key, or holds none.
For it the model keeps how much of the allowance it used this month and what
it has been charged so far. Staff and the customer act on the key.

```quint
type Kind = Percent | Unlimited
type Status = Unissued | Active | Exhausted | Expired | Revoked
type Terms = ListPrice | PercentOff | Waived
type Actor = Staff | Customer
type Deal = {
  kind: Kind, percent: int, allowance: int, status: Status, usesLeft: int,
  held: bool, holdsOther: bool, used: int, charged: int
}

pure val initial: Deal = {
  kind: Percent, percent: 0, allowance: 0, status: Unissued, usesLeft: 0,
  held: false, holdsOther: false, used: 0, charged: 0
}
```

### Without a key the plan is $15 and usage is the provider's price plus 20%

A percentage of an amount is never less than nothing and never more than the
amount. What an allowance covers of a charge is never more than the charge or
the room left in it.

```quint
pure val planPrice = 1500
pure val markupPercent = 20
pure val costValues = Set(0, 100, 500, 2400)
pure val percentValues = Set(0, 1, 25, 50, 100, 101)
pure val roomValues = Set(0, 100, 500, 5000)

pure def atMost(a: int, b: int): int = if (a < b) a else b
pure def atLeast(a: int, b: int): int = if (a > b) a else b
pure def markupOn(cost: int): int = if (cost > 0) cost * markupPercent / 100 else 0
pure def share(amount: int, percent: int): int = atLeast(0, atMost(amount, amount * percent / 100))
pure def covered(cost: int, room: int): int = atLeast(0, atMost(cost, room))

pure def planFee(terms: Terms, percent: int): int =
  if (terms == Waived) 0
  else if (terms == PercentOff) planPrice - share(planPrice, percent)
  else planPrice

pure def usagePrice(cost: int, terms: Terms, percent: int, room: int): int =
  if (cost <= 0) 0
  else if (terms == Waived) cost - covered(cost, room)
  else if (terms == PercentOff) cost + markupOn(cost) - share(markupOn(cost), percent)
  else cost + markupOn(cost)

pure def lawListPriceIsCostPlusTwentyPercent(cost: int, percent: int, room: int): bool =
  cost > 0 implies
    (usagePrice(cost, ListPrice, percent, room) == cost + markupOn(cost) and
     markupOn(cost) * 100 <= cost * markupPercent and planFee(ListPrice, percent) == planPrice)
```

### A percent key takes its percentage off the plan fee and the markup, and never off what the provider charged

The price with a percent key is never below the provider's and never above
list price. A 100% key leaves the provider's price exactly.

```quint
pure def lawPercentKeyNeverDiscountsTheProvider(cost: int, percent: int, room: int): bool =
  val paid = usagePrice(cost, PercentOff, percent, room)
  cost > 0 implies (cost <= paid and paid <= cost + markupOn(cost))

pure def lawPercentKeyTakesItsPercentOffThePlan(percent: int): bool =
  (1 <= percent and percent <= 100) implies
    planFee(PercentOff, percent) * 100 == planPrice * (100 - percent)

pure def lawAHundredPercentKeyLeavesTheProviderPrice(cost: int, room: int): bool =
  cost > 0 implies (usagePrice(cost, PercentOff, 100, room) == cost and planFee(PercentOff, 100) == 0)
```

### An unlimited key waives the plan fee and the markup and pays usage up to its allowance, and past it usage costs the provider's price exactly

What the organization pays and what the allowance covers always add up to
the provider's price: no markup is ever charged under this key.

```quint
pure def lawUnlimitedKeyWaivesFeeAndMarkup(cost: int, percent: int, room: int): bool =
  val paid = usagePrice(cost, Waived, percent, room)
  cost > 0 implies
    (planFee(Waived, percent) == 0 and paid + covered(cost, room) == cost and 0 <= paid and
     (room >= cost implies paid == 0) and (room <= 0 implies paid == cost))
```

### Redeeming needs an active key with uses left and an organization that holds no other key

Redeeming takes one use. An organization holds at most one key at a time: to
take another it gives up the one it has, and the use it took is not returned.

```quint
pure def canRedeem(d: Deal, by: Actor): bool =
  by == Customer and d.status == Active and d.usesLeft > 0 and not(d.held) and not(d.holdsOther)
pure def redeem(d: Deal, by: Actor): Deal =
  { ...d, held: true, usesLeft: d.usesLeft - 1, status: if (d.usesLeft == 1) Exhausted else Active }

pure def canTakeOther(d: Deal, by: Actor): bool = by == Customer and not(d.held) and not(d.holdsOther)
pure def takeOther(d: Deal, by: Actor): Deal = { ...d, holdsOther: true }

pure def canGiveUp(d: Deal, by: Actor): bool = by == Customer and (d.held or d.holdsOther)
pure def giveUp(d: Deal, by: Actor): Deal = { ...d, held: false, holdsOther: false }

pure def alwaysOneKeyAtATime(d: Deal): bool = not(d.held and d.holdsOther)
```

### A charge is priced by the key the organization holds, and its allowance is never overspent

A key that is not held changes no price.

```quint
pure def termsOf(d: Deal): Terms =
  if (not(d.held)) ListPrice else if (d.kind == Percent) PercentOff else Waived

pure def canCharge(d: Deal, cost: int): bool = cost > 0
pure def charge(d: Deal, cost: int): Deal =
  val room = d.allowance - d.used
  val terms = termsOf(d)
  { ...d, used: d.used + (if (terms == Waived) covered(cost, room) else 0),
    charged: d.charged + usagePrice(cost, terms, d.percent, room) }

pure def alwaysAllowanceIsNeverOverspent(d: Deal): bool =
  0 <= d.used and d.used <= d.allowance and d.charged >= 0
```

### The allowance refills only with a new month

Giving a key up and redeeming it again does not.

```quint
pure def canNewMonth(d: Deal): bool = d.used > 0
pure def newMonth(d: Deal): Deal = { ...d, used: 0 }

pure def stepAllowanceRefillsOnlyMonthly(before: Deal, via: str, after: Deal): bool =
  after.used < before.used implies via == "newMonth"
```

### An organization can use up an unlimited key's allowance and go on at the provider's price

```quint
pure def sometimesPastTheAllowance(d: Deal): bool =
  d.held and d.kind == Unlimited and d.used == d.allowance and d.charged > 0

pure val eval_witness_sometimesPastTheAllowance =
  (("issueUnlimited", 500, 1, Staff), ("redeem", Customer), ("charge", 2400, Customer))
```

## Story: Issue and revoke keys

> As VibeCloud staff, I want to issue a key with a clear size and number of
> uses and to revoke it later, so that a deal can end without touching
> anything already billed.

### Only staff issue a key: a percentage from 1 to 100 or a monthly allowance, with at least one use

A percent key carries no allowance, and neither does a key not yet issued.

```quint
pure val allowanceValues = Set(0, 500, 5000)
pure val usesValues = Set(0, 1, 2, 3)

pure def canIssuePercent(d: Deal, percent: int, uses: int, by: Actor): bool =
  by == Staff and d.status == Unissued and 1 <= percent and percent <= 100 and uses > 0
pure def issuePercent(d: Deal, percent: int, uses: int, by: Actor): Deal =
  { ...d, kind: Percent, percent: percent, allowance: 0, status: Active, usesLeft: uses }

pure def canIssueUnlimited(d: Deal, allowance: int, uses: int, by: Actor): bool =
  by == Staff and d.status == Unissued and allowance > 0 and uses > 0
pure def issueUnlimited(d: Deal, allowance: int, uses: int, by: Actor): Deal =
  { ...d, kind: Unlimited, percent: 0, allowance: allowance, status: Active, usesLeft: uses }

pure def alwaysIssuedKeyIsWellFormed(d: Deal): bool =
  if (d.status == Unissued) d.allowance == 0
  else if (d.kind == Percent) (1 <= d.percent and d.percent <= 100 and d.allowance == 0)
  else d.allowance > 0
```

### A key with no uses left is exhausted and cannot be redeemed

Other organizations redeem the same key, each taking one use.

```quint
pure def canRedeemElsewhere(d: Deal): bool = d.status == Active and d.usesLeft > 0
pure def redeemElsewhere(d: Deal): Deal =
  { ...d, usesLeft: d.usesLeft - 1, status: if (d.usesLeft == 1) Exhausted else Active }

pure def alwaysUsesMatchState(d: Deal): bool =
  d.usesLeft >= 0 and (d.status == Active implies d.usesLeft > 0) and
  (d.status == Exhausted implies d.usesLeft == 0)

pure def sometimesExhaustedElsewhere(d: Deal): bool = d.status == Exhausted and not(d.held)
```

### Only staff revoke a key, a key past its end date expires, and either way nobody holds it any more

```quint
pure def canRevoke(d: Deal, by: Actor): bool = by == Staff and (d.status == Active or d.status == Exhausted)
pure def revoke(d: Deal, by: Actor): Deal = { ...d, status: Revoked, held: false }

pure def canExpire(d: Deal): bool = d.status == Active or d.status == Exhausted
pure def expire(d: Deal): Deal = { ...d, status: Expired, held: false }

pure def alwaysOnlyALiveKeyIsHeld(d: Deal): bool =
  d.held implies (d.status == Active or d.status == Exhausted)
```

### Revoking takes effect on the next charge, which is at list price

```quint
pure def alwaysDeadKeyChargesListPrice(d: Deal): bool =
  (d.status == Revoked or d.status == Expired) implies termsOf(d) == ListPrice
```

### Revoking never reaches back: what was charged stays charged

Only a charge changes what the organization has been charged, and only
upwards.

```quint
pure def stepRevokingNeverReachesBack(before: Deal, via: str, after: Deal): bool =
  after.charged >= before.charged and (via != "charge" implies after.charged == before.charged)
```

### A revoked or expired key stays that way, and uses never come back

```quint
pure def stepDeadKeysStayDead(before: Deal, after: Deal): bool =
  (before.status == Revoked implies after.status == Revoked) and
  (before.status == Expired implies after.status == Expired) and
  (before.status != Unissued implies after.usesLeft <= before.usesLeft)
```

### A key can be revoked after an organization used it

```quint
pure def sometimesRevokedAfterUse(d: Deal): bool = d.status == Revoked and d.used > 0 and not(d.held)

pure val eval_witness_sometimesRevokedAfterUse =
  (("issueUnlimited", 500, 1, Staff), ("redeem", Customer), ("charge", 100, Customer), ("revoke", Staff))
```
