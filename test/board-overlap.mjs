/** Geometric zero-overlap check for lots, roads, and bridges. */
import { TILES } from "../js/data.js";
import {
  LOT_CLEAR_GAP,
  boxesOverlap,
  bridgeFootprints,
  lotFootprint,
  roadFootprint,
} from "../js/util.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const small = TILES.filter((t) => t.kind === "property" && !t.large);
const large = TILES.filter((t) => t.large);
assert(small.length >= 28 && small.length <= 32, `小地数量应在 28–32，实际 ${small.length}`);
assert(large.length === 4, `大地数量应是 4，实际 ${large.length}`);

const lots = TILES.filter((t) => t.kind === "property").map((t) => lotFootprint(t.index));
const roads = TILES.map((t) => roadFootprint(t.index));
const bridges = bridgeFootprints();
assert(lots.every((lot) => lot && lot.box), "地块足迹缺失");
assert(roads.length === TILES.length, "路面足迹数量不对");
assert(bridges.length === 4, `桥梁数量应是 4，实际 ${bridges.length}`);

for (let i = 0; i < lots.length; i++) {
  for (let j = i + 1; j < lots.length; j++) {
    assert(
      !boxesOverlap(lots[i].box, lots[j].box, LOT_CLEAR_GAP),
      `地块 ${lots[i].index} 与 ${lots[j].index} 重叠或间隙不足`,
    );
  }
  for (const road of roads) {
    assert(!boxesOverlap(lots[i].box, road.box, 0.02), `地块 ${lots[i].index} 压到路面 ${road.index}`);
  }
  for (const bridge of bridges) {
    assert(!boxesOverlap(lots[i].box, bridge.box, 0.02), `地块 ${lots[i].index} 压到桥梁 ${bridge.a}-${bridge.b}`);
  }
}

for (const tile of TILES.filter((t) => t.fork)) {
  assert(tile.kind !== "property", `桥梁格 ${tile.index} 不应带地产`);
}

console.log(`零重叠检查通过：小地 ${small.length}，大地 ${large.length}，桥梁 ${bridges.length}`);
