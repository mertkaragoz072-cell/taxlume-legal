# In-app purchases

The shop sells four products through the App Store (`expo-iap`). iOS only:
nothing is set up in Google Play, so Android shows no shop.

| Product id    | Type           | US price | What it gives                                  |
| ------------- | -------------- | -------- | ---------------------------------------------- |
| `removeads`   | Non-consumable | $1.99    | No full-screen ads (the optional ads stay)     |
| `starterpack` | Non-consumable | $2.99    | No full-screen ads, 10 time skips, 2,000 money |
| `skip5`       | Consumable     | $0.99    | 5 time skips                                   |
| `skip20`      | Consumable     | $1.99    | 20 time skips                                  |

A time skip does what one rewarded ad does: five minutes off a building,
research or upgrade wait, or finishes it when less is left.

## Where it lives

- `src/iap/products.ts` — what each product gives. Prices come from the store.
- `src/iap/wallet.ts` — what was paid for, kept apart from the town's save, so a
  new town, a prestige or a save code neither loses nor copies a purchase.
- `src/iap/PurchasesContext.tsx` — delivers a transaction, saves it, and only
  then marks it finished; an interrupted one is delivered at the next start.
- `src/iap/iapBackend.native.ts` — the App Store calls.
- `src/components/ShopModal.tsx` — the shop (gear menu → Shop, or "Get skips"
  on something being built), with "Restore purchases".

Restoring brings back the one-time entitlements only, not skips or money.

## Trying it

- Without a store: `EXPO_PUBLIC_IAP_MOCK=1 npx expo start` shows the shop with
  pretend products; every purchase succeeds. Never set it in a release build.
- Real flow: a TestFlight build with a Sandbox Apple account. The shop appears
  only when the App Store returns the products.

## Before it can go on sale (App Store Connect)

- [x] The four products exist, with prices and EN + TR names.
- [ ] Paid Applications agreement, banking and tax forms.
- [ ] A review screenshot (the shop) on each product.
- [ ] Add the four products to the app version being submitted: the first
      in-app purchase must go to review together with a new build.
- [ ] Publish the updated privacy and support pages.
