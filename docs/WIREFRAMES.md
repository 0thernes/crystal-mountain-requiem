# Wireframes

Design rule: the world is the hero. Chrome stays at the edges, gold marks state and discovery, blue marks focus.
The one signature element is the astrolabe compass, which doubles as the map.

## Loading

```text
┌────────────────────────────────────────────────┐
│                    ◆  ◇  ◆                     │
│              C R Y S T A L   M T N             │
│                    Requiem                     │
│        two lines of what you will do           │
│    Quality [Auto ▾]  (●) Orchestra  (●) Sound  │
│              [ Enter the mountain ]            │
│              ▬▬▬▬▬▬▬▬▬▬ progress               │
│          W A S D move … ? all controls         │
└────────────────────────────────────────────────┘
```

## Desktop HUD

```text
┌──────────────────────────────────────────────────────────────┐
│ CRYSTAL MOUNTAIN REQUIEM      [♫ ≡ 🌐 📖 🖼] [👁 ↗ 🎞 📷] [? ⛶ ⊘] │
│ Crystal Void  the original theme                              │
│                        ( notices )                            │
│                                                               │
│                         the world                             │
│                                                       ╭───╮  │
│ Altitude  Time  Mountain  Speed  Frames   contextual  │ N │  │
│                                            hint       ╰───╯  │
│                                                   waypoint    │
└──────────────────────────────────────────────────────────────┘
```

## Side panel (mixer, builds, journal, gallery)

```text
┌──────────────────────────────┬───────────────────────┐
│ HUD stays interactive        │ Panel title        ✕  │
│                              ├───────────────────────┤
│        the world             │ ▾ Section             │
│                              │   controls            │
│  telemetry        compass    │ ▸ Section             │
│  (compass shifts left)       │ ▸ Section             │
└──────────────────────────────┴───────────────────────┘
```

## Phone (portrait)

```text
┌──────────────────────┐        ┌──────────────────────┐
│ title / now playing  │        │ title / now playing  │
│   [toolbar wraps]    │        │   [toolbar]          │
│ ╭──╮      Altitude   │        │ ╭──╮       Altitude  │
│ │map│     Time       │        │ ╰──╯                 │
│ ╰──╯      Mountain   │        ├──────────────────────┤
│                      │        │ Panel as a bottom    │
│       the world      │        │ sheet (62% height)   │
│        notices       │        │                      │
│  (stick)       [▲]   │        │                      │
│                [▼]   │        │                      │
└──────────────────────┘        └──────────────────────┘
```

## Photograph dialog

```text
┌───────────────────────────────────────────────┐
│ Photograph                                  ✕ │
│        [ supersampled preview image ]         │
│               3840 × 2400 PNG                 │
│ [caption…………]  [Keep in gallery]  [Save PNG]  │
└───────────────────────────────────────────────┘
```

## Controls help

```text
┌──────────────────────────────────────────────────────────┐
│ Controls                                               ✕ │
│ Action          Keyboard and mouse   Touch     Gamepad   │
│ Move            W A S D or arrows    Stick     Left      │
│ …               …                    …         …         │
└──────────────────────────────────────────────────────────┘
```
