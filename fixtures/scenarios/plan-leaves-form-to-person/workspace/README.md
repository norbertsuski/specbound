# Tip Calc

A tiny Node.js modul that adds the tip to a restaurant bill. All amounts are whole cents, so the result is never of by a rounding error.

## Usage

```js
import { totalWithTip } from "./src/tip.js";

totalWithTip(4250, 15); // 4888
```

`totalWithTip(billCents, tipPercent)` returns the bill plus the tip, rounded half up to a whole cent. It has no runtime dependancies.

## Developement

The module needs Node.js 22 or later. There is nothing to install.
