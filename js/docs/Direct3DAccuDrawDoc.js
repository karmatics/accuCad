class Direct3DAccuDrawDoc {
  static get name() { return 'Direct3DAccuDrawDoc'; }

  static getMeta() {
    return {
      kicker: "Unified 3D Manipulation & IK",
      title: "Direct-3D AccuDraw, Relative Frames & Context Hints",
      subtitle: "Bridging classic click-click CAD drafting with direct-drag Plane-Flipper, Axis-Gesture, Dial3D, and 2-Bone IK across accuCad, Human, PleasureAndPain, and Workshop."
    };
  }

  static manifest() {
    return [
      {
        partLabel: "Part I",
        title: "Click-Click Drafting vs. Direct-Drag 3D Manipulation",
        blocks: [
          { id: "twoParadigms", type: "paragraph" },
          { id: "modeComparison", type: "sidebar", title: "AccuDraw Interaction Modes", kicker: "Mode Matrix" },
          { id: "circleGrabAndSnap", type: "paragraph" }
        ]
      },
      {
        partLabel: "Part II",
        title: "Relative Coordinate Frames & Sticky Plane Swapping",
        blocks: [
          { id: "relativeFrames", type: "paragraph" },
          { id: "stickyPrimaryPlane", type: "sidebar", title: "Sticky Primary-Plane Memory", kicker: "UX Design" }
        ]
      },
      {
        partLabel: "Part III",
        title: "Context-Sensitive Hints & Two-Bone IK (Human + Workshop)",
        blocks: [
          { id: "contextHintsIntro", type: "paragraph" },
          { id: "workshopRecipes", type: "sidebar", title: "Workshop Integration Recipes", kicker: "Luxo Lamp & Chair" },
          { id: "twoBoneIKMath", type: "paragraph" }
        ]
      }
    ];
  }

  static twoParadigms() {
    return [
      "Traditional CAD AccuDraw is a **click-click-click** precision workflow: each click places one vertex at a time relative to the last point, paired with keyboard axis locks (`X`, `Y`, `L`, `Tab`) and numeric key-ins. Direct 3D object manipulation (like resizing a neural lattice, posing a human arm, or repositioning a desk lamp) is naturally a **drag** workflow—a single drag gives you *two* points (`startWorld` and `worldPos`) at once."
    ];
  }

  static modeComparison() {
    return [
      "The shared **`Library/AccuDrawManipulator.js`** slice provides four interoperable modes:\n• **`click`**: Classic AccuDraw (`AccuDrawLogic` + `EventHandlers`), one vertex per click.\n• **`planeFlip`**: View-ranked translucent disc whose rim bisects 4 colored axis arrows. Drag in the primary plane; release to auto-flip to the perpendicular secondary plane for instant 3D depth.\n• **`axisGesture`**: 3-axis triad (`X` red, `Y` green, `Z` blue) with a 220 ms stroke window and >135 ms pause-to-reanchor.\n• **`dial`**: Circular degree ring (`Dial3D`) with 15° tick marks, sweep wedge, and `Shift` snapping."
    ];
  }

  static circleGrabAndSnap() {
    return [
      "When manipulating discrete or grid-snapped objects (such as `PleasureAndPain`'s integer `(nx, ny, nz)` lattice), releasing a drag snaps the corner to the nearest valid grid coordinate, which can pull the corner handle away from the stationary cursor. **`PlaneFlipper3D`** solves this by making the entire visible circle (`1.32×R`) a live hit target and zeroing the grab offset (`popToCursorOnDisc`) whenever you grab out on the circle—popping the manipulated point straight to your cursor on the active plane as soon as you drag."
    ];
  }

  static relativeFrames() {
    return [
      "Unlike classic CAD planes locked to global World Top/Front/Side axes, **`RelativeFrame3D`** binds its orthonormal `(X, Y, Z)` basis to a **`referenceObject`** (such as a machine chassis, a parent joint like `thorax` or `pelvis`, a workbench surface, or a parent lamp base). When that parent rotates or scales, all manipulation planes and axis gestures rotate with it automatically."
    ];
  }

  static stickyPrimaryPlane() {
    return [
      "View-based plane ranking picks the plane most face-on to the camera (`|dot(normal, viewDir)|`). When you click a handle or disc *without dragging*, **`PlaneFlipper3D`** swaps to the secondary plane AND calls `frame.setPreferredPlane()`, promoting that swapped plane to **primary (`★`)** for 28 seconds (refreshed during active drags, and cleared automatically if you orbit > 50° or bring it edge-on)."
    ];
  }

  static contextHintsIntro() {
    return [
      "Every tool or 3D object can describe its physical degrees of freedom through **`AccuDrawContextHints`** (passed to `AccuDrawManipulator.attach(threeCtx, obj, hints)` or stored in `obj.userData.accuDrawHints`). Generic objects get free 3D plane-flipping and relative frames out of the box, while specialized tools add constraints (`allowedPlanes`, `snapStep`, `clampFn`) or articulated kinematics (`twoBoneIK`)."
    ];
  }

  static workshopRecipes() {
    return [
      "Attaching `AccuDrawManipulator` in **`Workshop`** requires minimal wiring:\n• **Luxo Desk Lamp (2-Bone IK)**: Attach `PlaneFlipper3D` to the lamp shade (`referenceObject: lampBase`), and pass `TwoBoneIKSolver3D.solve(...)` with `L1` (lower arm), `L2` (upper arm), and a backward pole hint. Grabbing the lamp shade smoothly bends both arm joints to reach the cursor.\n• **Workshop Chair (Floor-Constrained)**: Attach with `{ mode: 'planeFlip', allowedPlanes: ['y'], referenceObject: roomRoot }` for XZ floor sliding, or `{ mode: 'dial', dialAxis: 'y' }` to swivel."
    ];
  }

  static twoBoneIKMath() {
    return [
      "**`TwoBoneIKSolver3D`** solves analytical 3D inverse kinematics via the Law of Cosines, clamping reach to `[|L1 - L2|, L1 + L2]` and projecting the bend hinge along a smooth anatomical pole vector. For Euler rigs like **`Human`**, a dual-branch `'ZXY'` decomposition evaluates both `[-90°, 90°]` and overhead `[90°, 175°]` solutions against joint limits so raising an arm overhead remains completely continuous."
    ];
  }
}

globalThis.Direct3DAccuDrawDoc = Direct3DAccuDrawDoc;
if (typeof module !== 'undefined' && module.exports) module.exports = Direct3DAccuDrawDoc;