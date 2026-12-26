import { useEffect, useState } from "react";
import { levelFromXp, useStore } from "../game/store";
import {
  BIKE_SLOTS, BIKES, CAR_SLOTS, CARS, CUSTOM_OPTIONS, getVehicle, MAX_UPGRADE, optionOf, SLOT_LABEL, statBars, UPGRADE_INFO, UPGRADE_KEYS, upgradeCost,
  type Category, type VehicleSpec,
} from "../game/vehicles";
import { audio } from "../game/audio";
import { cn } from "../utils/cn";
import { Button, click, Panel } from "./common";

const upgradeLevel = (u: Record<string, number> | undefined) => Object.values(u ?? {}).reduce((a, b) => a + b, 0);

export function Stats({ v }: { v: VehicleSpec }) {
  const upgrades = useStore((s) => s.upgrades[v.id]);
  return (
    <div className="space-y-1">
      {statBars(v, upgrades).map((b) => (
        <div key={b.label} className="flex items-center gap-2 text-xs">
          <span className="w-24 text-white/60">{b.label}</span>
          <div className="h-2 flex-1 overflow-hidden rounded bg-white/10">
            <div className="h-full bg-gradient-to-r from-red-500 to-amber-400 transition-all" style={{ width: `${b.value}%` }} />
          </div>
          <span className="w-16 text-right font-mono">{b.text}</span>
        </div>
      ))}
    </div>
  );
}

function VehicleStrip({ ownedOnly }: { ownedOnly?: boolean }) {
  const { selected, select, owned, equipped, xp, upgrades } = useStore();
  const [cat, setCat] = useState<Category>(getVehicle(selected).cat);
  const level = levelFromXp(xp).level;
  const list = (cat === "car" ? CARS : BIKES).filter((v) => !ownedOnly || owned.includes(v.id));
  return (
    <div className="mb-3">
      <div className="mb-2 flex gap-2">
        {(["car", "bike"] as const).map((c) => (
          <Button
            key={c}
            variant={cat === c ? "primary" : "ghost"}
            className="flex-1"
            onClick={() => {
              setCat(c);
              const l = (c === "car" ? CARS : BIKES).filter((v) => !ownedOnly || owned.includes(v.id));
              if (l[0]) select(l.find((v) => v.id === equipped)?.id ?? l[0].id);
            }}
          >
            {c === "car" ? "Cars" : "Motorcycles"}
          </Button>
        ))}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {list.map((v) => (
          <button
            key={v.id}
            onClick={() => {
              click();
              select(v.id);
            }}
            className={cn("w-32 shrink-0 rounded-lg p-2 text-left ring-1", selected === v.id ? "bg-red-500/25 ring-red-400" : "bg-white/5 ring-white/10")}
          >
            <div className="h-1 rounded" style={{ background: v.color }} />
            <div className="mt-1 truncate text-xs font-bold">{v.name}</div>
            <div className="text-[10px] text-white/55">
              {equipped === v.id ? "✓ Equipped" : owned.includes(v.id) ? `Owned · Upg ${upgradeLevel(upgrades[v.id])}` : level < v.level ? `🔒 Level ${v.level}` : `◉ ${v.price.toLocaleString()}`}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function Header({ v }: { v: VehicleSpec }) {
  return (
    <div className="mb-3">
      <h3 className="text-2xl font-black uppercase italic">{v.name}</h3>
      <p className="text-sm text-white/55">{v.blurb}</p>
    </div>
  );
}

function useSelectionReset() {
  const select = useStore((s) => s.select);
  useEffect(() => () => select(useStore.getState().equipped), [select]);
}

export function GarageScreen() {
  const { selected, owned, equipped, coins, xp, buyVehicle, equip, upgrades, go } = useStore();
  const v = getVehicle(selected);
  const level = levelFromXp(xp).level;
  const has = owned.includes(v.id);
  useSelectionReset();
  return (
    <Panel title="Vehicle Garage">
      <VehicleStrip />
      <Header v={v} />
      <Stats v={v} />
      <div className="mt-3 flex justify-between text-sm">
        <span className="text-white/60">Upgrade level</span>
        <span>
          {upgradeLevel(upgrades[v.id])} / {UPGRADE_KEYS.length * MAX_UPGRADE}
        </span>
      </div>
      {!has && (
        <div className="mt-2 rounded-lg bg-white/5 p-3 text-sm">
          <div className="flex justify-between">
            <span>Price</span>
            <b className={coins >= v.price ? "text-amber-300" : "text-red-400"}>◉ {v.price.toLocaleString()}</b>
          </div>
          <div className="flex justify-between">
            <span>Unlock requirement</span>
            <b className={level >= v.level ? "text-emerald-400" : "text-red-400"}>Player level {v.level}</b>
          </div>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {!has ? (
          <Button variant="gold" className="flex-1 py-3" disabled={coins < v.price || level < v.level} onClick={() => buyVehicle(v.id) && audio.coin(true)}>
            {level < v.level ? `Reach level ${v.level}` : coins < v.price ? "Not enough coins" : "Purchase & equip"}
          </Button>
        ) : (
          <>
            <Button variant="primary" className="flex-1 py-3" disabled={equipped === v.id} onClick={() => equip(v.id)}>
              {equipped === v.id ? "✓ Equipped" : "Equip"}
            </Button>
            <Button onClick={() => { equip(v.id); go("modes"); }}>Race it</Button>
          </>
        )}
      </div>
    </Panel>
  );
}

export function UpgradeScreen() {
  const { selected, owned, upgrades, coins, buyUpgrade, equipped, select } = useStore();
  const v = getVehicle(owned.includes(selected) ? selected : equipped);
  useEffect(() => {
    if (!owned.includes(selected)) select(equipped);
  }, [selected, owned, equipped, select]);
  useSelectionReset();
  return (
    <Panel title="Upgrades">
      <VehicleStrip ownedOnly />
      <Header v={v} />
      <Stats v={v} />
      <div className="mt-4 space-y-2">
        {UPGRADE_KEYS.map((k) => {
          const l = upgrades[v.id]?.[k] ?? 0;
          const cost = upgradeCost(v, l);
          return (
            <div key={k} className="flex items-center gap-3 rounded-lg bg-white/5 p-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold uppercase">{UPGRADE_INFO[k].label}</div>
                <div className="text-[11px] text-white/50">{UPGRADE_INFO[k].desc}</div>
                <div className="mt-1 flex gap-1">
                  {Array.from({ length: MAX_UPGRADE }, (_, i) => (
                    <div key={i} className={cn("h-1.5 w-6 rounded", i < l ? "bg-orange-400" : "bg-white/10")} />
                  ))}
                </div>
              </div>
              <Button variant="gold" className="w-24 shrink-0 px-2" disabled={l >= MAX_UPGRADE || coins < cost} onClick={() => buyUpgrade(v.id, k) && audio.coin()}>
                {l >= MAX_UPGRADE ? "Max" : `◉ ${cost.toLocaleString()}`}
              </Button>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

export function CustomScreen() {
  const { selected, owned, equipped, select, custom, purchased, rewards, coins, xp, applyOption } = useStore();
  const v = getVehicle(owned.includes(selected) ? selected : equipped);
  useEffect(() => {
    if (!owned.includes(selected)) select(equipped);
  }, [selected, owned, equipped, select]);
  useSelectionReset();
  const [slot, setSlot] = useState("paint");
  const slots = v.cat === "car" ? CAR_SLOTS : BIKE_SLOTS;
  const active = slots.includes(slot) ? slot : "paint";
  const current = optionOf(active, custom[v.id] ?? {}).id;
  const level = levelFromXp(xp).level;
  return (
    <Panel title="Customization">
      <VehicleStrip ownedOnly />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {slots.map((s) => (
          <Button key={s} variant={s === active ? "primary" : "ghost"} className="px-2.5 py-1.5 text-xs" onClick={() => setSlot(s)}>
            {SLOT_LABEL[s]}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {CUSTOM_OPTIONS[active].map((o) => {
          const key = `${active}:${o.id}`;
          const have = (o.price === 0 && !o.reward) || purchased[v.id]?.includes(key) || (o.reward && rewards.includes(key));
          const locked = !have && (o.reward || coins < o.price || level < (o.level ?? 1));
          return (
            <button
              key={o.id}
              disabled={locked}
              onClick={() => {
                click();
                applyOption(v.id, active, o.id);
              }}
              className={cn("flex items-center gap-2 rounded-lg p-2.5 text-left ring-1 disabled:opacity-45", current === o.id ? "bg-red-500/25 ring-red-400" : "bg-white/5 ring-white/10 hover:bg-white/10")}
            >
              {(o.color !== undefined) && <span className="h-7 w-7 shrink-0 rounded-full ring-2 ring-white/30" style={{ background: o.color || v.color }} />}
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{o.label}</span>
                <span className="block text-[11px] text-white/55">
                  {current === o.id ? "Fitted" : have ? "Owned" : o.reward ? "🔒 Mission reward" : level < (o.level ?? 1) ? `🔒 Level ${o.level}` : `◉ ${o.price}`}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-white/40">Drag the 3D preview to rotate it. Purchases are per vehicle.</p>
    </Panel>
  );
}
