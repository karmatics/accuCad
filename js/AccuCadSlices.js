class AccuCadSlices {
  static _loadPromises = new Map();

  static getSliceManifest() {
      if (typeof globalThis.CadModules !== 'undefined') {
        return globalThis.CadModules.getSliceManifest();
      }
      return {
        compass: [
          { lib: 'DomBasics.js', cls: 'DomBasics' },
          { path: 'js/ArcSquircleCalc.js', cls: 'ArcSquircleCalc' },
          { path: 'js/BezierSquircleCalc.js', cls: 'BezierSquircleCalc' },
          { path: 'js/Squircle3D.js', cls: 'Squircle3D' },
          { path: 'js/ui/AccuDrawInput.js', cls: 'AccuDrawInput' },
          { path: 'js/ui/AccuDrawUi.js', cls: 'AccuDrawUi' },
          { path: 'js/AccuDraw.js', cls: 'AccuDraw' }
        ],
        logic: [
          { path: 'js/GeometryUtils3D.js', cls: 'GeometryUtils3D' },
          { path: 'js/GeneratePoint.js', cls: 'GeneratePoint' },
          { path: 'js/CameraOrbitAnimator.js', cls: 'CameraOrbitAnimator' },
          { path: 'js/TransformView.js', cls: 'TransformView' },
          { path: 'js/ViewManipulator.js', cls: 'ViewManipulator' },
          { path: 'js/accudraw/AccuDrawLogic.js', cls: 'AccuDrawLogic' }
        ],
        snapping: [
          { path: 'js/HighlightUtilities.js', cls: 'HighlightUtilities' },
          { path: 'js/TentativePointHandler.js', cls: 'TentativePointHandler' }
        ],
        keyboard: [
          { lib: 'PopupBox.js', cls: 'PopupBox' },
          { lib: 'KeyCommandHandler.js', cls: 'KeyCommandHandler' },
          { path: 'js/SmartDrawKeys.js', cls: 'SmartDrawKeys' }
        ],
        drawing: [
          { path: 'js/RoundingUtils3D.js', cls: 'RoundingUtils3D' },
          { path: 'js/BezierVertex.js', cls: 'BezierVertex' },
          { path: 'js/UpdateControlPoints.js', cls: 'UpdateControlPoints' },
          { path: 'js/elements/CadElement.js', cls: 'CadElement' },
          { path: 'js/elements/PathElement.js', cls: 'PathElement' },
          { path: 'js/elements/RectangleElement.js', cls: 'RectangleElement' },
          { path: 'js/elements/ArcElement.js', cls: 'ArcElement' },
          { path: 'js/elements/CurveElement.js', cls: 'CurveElement' },
          { path: 'js/elements/CapsuleElement.js', cls: 'CapsuleElement' },
          { path: 'js/ElementOperations.js', cls: 'ElementOperations' },
          { path: 'js/commands/BaseDrawCommand.js', cls: 'BaseDrawCommand' },
          { path: 'js/commands/DrawPathCommand.js', cls: 'DrawPathCommand' },
          { path: 'js/commands/DrawRectangleCommand.js', cls: 'DrawRectangleCommand' },
          { path: 'js/commands/DrawArcCommand.js', cls: 'DrawArcCommand' },
          { path: 'js/commands/DrawCircleCommand.js', cls: 'DrawCircleCommand' },
          { path: 'js/commands/DrawCurveCommand.js', cls: 'DrawCurveCommand' },
          { path: 'js/commands/DrawCapsuleCommand.js', cls: 'DrawCapsuleCommand' },
          { path: 'js/commands/MoveElementCommand.js', cls: 'MoveElementCommand' },
          { path: 'js/commands/RotateElementCommand.js', cls: 'RotateElementCommand' },
          { path: 'js/commands/ScaleElementCommand.js', cls: 'ScaleElementCommand' },
          { path: 'js/commands/DeleteElementCommand.js', cls: 'DeleteElementCommand' },
          { path: 'js/EventHandlers.js', cls: 'EventHandlers' }
        ]
      };
    }
  static resolveAccuCadUrl(relPath) {
    const clean = String(relPath || '').replace(/^\/+/, '');
    if (typeof window !== 'undefined' && window.location) {
      const host = window.location.hostname || '';
      if (host.endsWith('.github.io')) {
        const user = host.split('.')[0] || 'karmatics';
        return `https://${user}.github.io/accuCad/${clean}`;
      }
      if (window.location.protocol === 'about:') {
        try {
          const pHost = window.parent?.location?.hostname || '';
          if (pHost.endsWith('.github.io')) {
            return `https://${pHost.split('.')[0] || 'karmatics'}.github.io/accuCad/${clean}`;
          }
          if (window.parent?.location?.origin && window.parent.location.origin !== 'null') {
            return `${window.parent.location.origin}/accuCad/${clean}`;
          }
        } catch (e) {}
        return `https://karmatics.github.io/accuCad/${clean}`;
      }
    }
    return `/accuCad/${clean}`;
  }

  static async _loadScriptOnce(entry) {
      if (entry.cls && typeof globalThis[entry.cls] !== 'undefined') {
        return true;
      }
      const url = entry.lib ? this.resolveLibraryUrl(entry.lib) : this.resolveAccuCadUrl(entry.path);
      if (this._loadPromises.has(url)) {
        return await this._loadPromises.get(url);
      }

      const p = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.async = false;
        s.onload = () => resolve(true);
        s.onerror = () => reject(new Error(`[AccuCadSlices] Failed loading ${url}`));
        document.head.appendChild(s);
      });
      this._loadPromises.set(url, p);
      return await p;
    }

  static async loadSlices(sliceNames = ['compass', 'logic']) {
      const manifest = this.getSliceManifest();
      const list = Array.isArray(sliceNames) ? sliceNames : [sliceNames];

      for (const name of list) {
        const key = name === 'tools' ? 'drawing' : name;
        const entries = manifest[key];
        if (!entries) continue;
        for (const entry of entries) {
          await this._loadScriptOnce(entry);
        }
      }
      return true;
    }

  static async mountOnThreeJSLoader(threeApp, options = {}) {
      if (!threeApp || !threeApp.scene || !threeApp.camera || !threeApp.renderer) {
        throw new Error('[AccuCadSlices] mountOnThreeJSLoader requires an initialized ThreeJSLoader instance.');
      }

      if (typeof DomBasics !== 'undefined' && typeof DomBasics.run === 'function') {
        DomBasics.run();
      }

      const wantKeyboard = options.keyboard !== false;
      const wantSnapping = options.snapping !== false;
      const wantTools = Boolean(options.tools || options.drawing);

      const slicesToLoad = Array.isArray(options.slices) ? [...options.slices] : ['compass', 'logic'];
      if (wantSnapping && !slicesToLoad.includes('snapping')) slicesToLoad.push('snapping');
      if (wantKeyboard && !slicesToLoad.includes('keyboard')) slicesToLoad.push('keyboard');
      if (wantTools && !slicesToLoad.includes('drawing')) slicesToLoad.push('drawing');

      await this.loadSlices(slicesToLoad);

      const THREE = threeApp.THREE || globalThis.THREE;
      const PLANE_MATRICES = {
        top: [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
        front: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
        side: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]]
      };

      const initialPlane = options.initialPlane || 'top';
      const initialMatrix = (PLANE_MATRICES[initialPlane] || PLANE_MATRICES.top).map(r => [...r]);

      const threeDView = {
        scene: threeApp.scene,
        camera: threeApp.camera,
        renderer: threeApp.renderer,
        target: (threeApp.controls && threeApp.controls.target) ? threeApp.controls.target : new THREE.Vector3(0, 0, 0),
        envRotation: 0
      };

      if (typeof CameraOrbitAnimator !== 'undefined') CameraOrbitAnimator.setDependencies(threeDView);
      if (typeof ViewManipulator !== 'undefined') ViewManipulator.setDependencies(threeDView);
      if (typeof PopupBox !== 'undefined' && typeof PopupBox.init === 'function') PopupBox.init();

      const persistedElements = options.cadElements || (threeApp._accuCadElements ||= []);
      const origControlsEnabled = threeApp.controls ? threeApp.controls.enabled : true;
      const origMouseButtons = threeApp.controls && threeApp.controls.mouseButtons
        ? { ...threeApp.controls.mouseButtons }
        : null;

      const adapter = {
        view: threeDView,
        domElement: threeApp.renderer.domElement,
        cadElements: persistedElements,
        commands: {},
        activeCommand: null,
        currentColor: options.currentColor || '#00f2fe',
        lineWidth: options.lineWidth || 3,
        commandControlValue: options.commandControlValue || 0.25,
        origin: Array.isArray(options.center) ? options.center.slice() : [0, 0, 0],
        basePlaneMatrix: initialMatrix.map(r => [...r]),
        rotationMatrix: initialMatrix.map(r => [...r]),
        floatingOrigin: options.floatingOrigin !== false,
        zPlaneLocked: false,
        indexEnabled: options.indexEnabled !== false,
        indexTolerance: options.indexTolerance || 0.2,
        chordThreshold: options.chordThreshold || 50,
        viewControlMode: options.viewMode || 'smart-drag',
        wheelZoomMode: options.wheelZoomMode || 'always',
        previousPoints: [],
        tentativeMarker: null,
        tentativeProjectionLine: null,
        _highlightedElement: null,
        _tentativeTimeout: null,
        _lastMousePosition: null,
        _lastWorldPoint: null,
        _lastControlMousePos: null,
        _ctrlDown: false,
        _lockedHoverPoint: null,
        _lastMetaWorldPoint: null,
        _shiftDown: false,
        _pointerDragState: null,
        leftDownTime: null,
        rightDownTime: null,
        pendingClickTimer: null,
        keyboardEnabled: wantKeyboard,
        isKeystrokeCaptureActive: wantKeyboard,
        accuDraw: null,
        accuDrawLogic: null,
        keyScope: null,

        onAccuDrawStateChange(logicRef) {
          if (typeof options.onMotion === 'function' && logicRef) {
            options.onMotion(logicRef.lastLocalDelta, logicRef);
          }
        },

        _storePoint(pointData) {
          this.previousPoints.push(pointData);
          if (this.previousPoints.length > 10) this.previousPoints.shift();
        },

        registerCommand(name, command) {
          this.commands[name] = command;
        },

        setCommand(newCommand) {
          if (this.activeCommand && typeof this.activeCommand.reset === 'function') {
            this.activeCommand.reset();
          }
          this.activeCommand = newCommand || null;
          if (typeof options.onToolChange === 'function') {
            options.onToolChange(newCommand);
          }
        },

        setCommandByName(name) {
          if (name === 'orbit' || !name) {
            this.setCommand(null);
            if (threeApp.controls) {
              threeApp.controls.enabled = origControlsEnabled;
              if (origMouseButtons) threeApp.controls.mouseButtons = { ...origMouseButtons };
            }
            return true;
          }
          if (this.commands[name]) {
            this.setCommand(this.commands[name]);
            if (threeApp.controls) {
              threeApp.controls.enabled = false;
            }
            return true;
          }
          return false;
        },

        setViewControlMode(mode) {
          const valid = ['smart-drag', 'middle-right', 'modifiers'];
          if (valid.includes(mode)) {
            this.viewControlMode = mode;
          }
          return this.viewControlMode;
        },

        setWheelZoomMode(mode) {
          const valid = ['always', 'when-focused', 'alt'];
          if (valid.includes(mode)) {
            this.wheelZoomMode = mode;
          }
          return this.wheelZoomMode;
        },

        setColor(colorInput) {
          this.currentColor = colorInput ? String(colorInput).trim() : '#00f2fe';
        },

        setLineWidth(width) {
          this.lineWidth = Math.max(1, Number(width) || 2);
        },

        setDrawingPlane(planeType) {
          let m;
          if (planeType === 'view' && threeApp.camera) {
            threeApp.camera.updateMatrixWorld(true);
            const vX = new THREE.Vector3();
            const vY = new THREE.Vector3();
            const vZ = new THREE.Vector3();
            threeApp.camera.matrixWorld.extractBasis(vX, vY, vZ);
            m = [[vX.x, vX.y, vX.z], [vY.x, vY.y, vY.z], [vZ.x, vZ.y, vZ.z]];
          } else {
            m = (PLANE_MATRICES[planeType] || PLANE_MATRICES.top).map(r => [...r]);
          }
          this.basePlaneMatrix = m.map(r => [...r]);
          this.rotationMatrix = m;
          if (this.accuDraw) this.accuDraw.setRotationAnimated(m, 0.25);
          if (this.accuDrawLogic) this.accuDrawLogic.setRotation(m);
          if (typeof options.onPlaneChange === 'function') options.onPlaneChange(planeType);
          this.refreshMousePosition();
        },

        setOrigin(newOrigin) {
          if (!Array.isArray(newOrigin) || newOrigin.length < 3) return;
          this.origin = newOrigin.slice();
          if (this.accuDraw) this.accuDraw.setCenterAnimated(this.origin, 0.2);
          if (this.accuDrawLogic) this.accuDrawLogic.setOrigin(this.origin);
          this.refreshMousePosition();
        },

        getLastWorldPoint() {
          return this._lastWorldPoint;
        },

        resetOrientationToBasePlane(animated = true) {
          if (!this.basePlaneMatrix) {
            this.basePlaneMatrix = PLANE_MATRICES.top.map(r => [...r]);
          }
          this.rotationMatrix = this.basePlaneMatrix.map(r => [...r]);
          if (this.accuDraw) {
            if (animated && typeof this.accuDraw.setRotationAnimated === 'function') {
              this.accuDraw.setRotationAnimated(this.rotationMatrix, 0.2);
            } else {
              this.accuDraw.update({ rotationMatrix: this.rotationMatrix });
            }
          }
          if (this.accuDrawLogic) this.accuDrawLogic.setRotation(this.rotationMatrix);
          this.refreshMousePosition();
          return this.rotationMatrix;
        },

        alignToSurfaceNormal(normalVector) {
          if (!normalVector) return null;
          const nx0 = normalVector[0] !== undefined ? normalVector[0] : normalVector.x;
          const ny0 = normalVector[1] !== undefined ? normalVector[1] : normalVector.y;
          const nz0 = normalVector[2] !== undefined ? normalVector[2] : normalVector.z;
          const len = Math.hypot(nx0, ny0, nz0);
          if (len < 1e-9) return null;
          const nx = nx0 / len, ny = ny0 / len, nz = nz0 / len;
          let upX = 0, upY = 1, upZ = 0;
          if (Math.abs(ny) > 0.95) { upX = 0; upY = 0; upZ = 1; }
          let xx = upY * nz - upZ * ny;
          let xy = upZ * nx - upX * nz;
          let xz = upX * ny - upY * nx;
          const xLen = Math.hypot(xx, xy, xz) || 1;
          xx /= xLen; xy /= xLen; xz /= xLen;
          const yx = ny * xz - nz * xy;
          const yy = nz * xx - nx * xz;
          const yz = nx * xy - ny * xx;
          const matrix = [[xx, xy, xz], [yx, yy, yz], [nx, ny, nz]];
          this.rotationMatrix = matrix;
          if (this.accuDraw) this.accuDraw.setRotationAnimated(matrix, 0.25);
          if (this.accuDrawLogic) this.accuDrawLogic.setRotation(matrix);
          this.refreshMousePosition();
          return matrix;
        },

        refreshMousePosition() {
          if (this._lastMousePosition && typeof globalThis.EventHandlers !== 'undefined') {
            globalThis.EventHandlers.handleMouseMove(this, {
              clientX: this._lastMousePosition.clientX,
              clientY: this._lastMousePosition.clientY,
              altKey: this._ctrlDown,
              shiftKey: this._shiftDown,
              buttons: 0
            });
          }
          if (typeof options.onRefresh === 'function') options.onRefresh();
        },

        handleKeyDown(event) {
          if (typeof globalThis.EventHandlers !== 'undefined') {
            globalThis.EventHandlers.handleKeyDown(this, event);
          }
        }
      };

      const accuDraw = new globalThis.AccuDraw(threeDView, {
        squircleAmount: options.squircleAmount !== undefined ? options.squircleAmount : 0.48,
        center: adapter.origin.slice(),
        rotationMatrix: adapter.rotationMatrix.map(r => [...r]),
        color: options.color !== undefined ? options.color : 0x00f2fe,
        outlineThickness: options.outlineThickness || 2.5,
        opacity: options.opacity !== undefined ? options.opacity : 0.35,
        size: options.size !== undefined ? options.size : 0.85,
        depthTest: options.depthTest !== undefined ? options.depthTest : false,
        cameraOffset: options.cameraOffset !== undefined ? options.cameraOffset : 0.02,
        showUi: options.showUi === true,
        baseController: adapter
      });

      adapter.accuDraw = accuDraw;
      threeApp.scene.add(accuDraw.getObject3D());

      let logic = null;
      if (typeof globalThis.AccuDrawLogic !== 'undefined') {
        logic = new globalThis.AccuDrawLogic(adapter);
        logic.setOrigin(adapter.origin.slice());
        logic.setRotation(adapter.rotationMatrix.map(r => [...r]));
        adapter.accuDrawLogic = logic;

        if (typeof options.onMotion === 'function') {
          const origOnMotion = logic.onMotion.bind(logic);
          logic.onMotion = (...args) => {
            origOnMotion(...args);
            options.onMotion(logic.lastLocalDelta, logic);
          };
        }
      }

      let eventHandlersBound = false;
      const ensureEventHandlers = () => {
        if (!eventHandlersBound && typeof globalThis.EventHandlers !== 'undefined') {
          globalThis.EventHandlers.setupEventListeners(adapter);
          eventHandlersBound = true;
        }
      };

      ensureEventHandlers();

      const setupKeyboard = async (enable = true) => {
        await this.loadSlices(['keyboard', 'snapping']);
        if (!adapter.keyScope && typeof globalThis.KeyCommandHandler !== 'undefined' && typeof globalThis.SmartDrawKeys !== 'undefined') {
          globalThis.KeyCommandHandler.init();
          const scope = globalThis.KeyCommandHandler.createScope('slice_' + Math.random().toString(36).slice(2, 8), {
            container: options.keyboardContainer || threeApp.renderer.domElement,
            extraContainers: Array.isArray(options.extraContainers) ? options.extraContainers : [],
            requireFocusOrHover: true,
            onFocusChange: options.onKeyboardFocusChange
          });
          globalThis.SmartDrawKeys.initializeKeyCommands(scope, adapter);
          adapter.keyScope = scope;
        }
        ensureEventHandlers();
        adapter.keyboardEnabled = Boolean(enable);
        adapter.isKeystrokeCaptureActive = Boolean(enable);
        if (adapter.keyScope) {
          adapter.keyScope.setPaused(!enable);
        }
        return adapter.keyScope;
      };

      if (wantKeyboard) {
        await setupKeyboard(true);
      }

      let toolsLoaded = false;
      const loadTools = async (toolOptions = {}) => {
        if (!toolsLoaded) {
          await this.loadSlices(['snapping', 'keyboard', 'drawing']);
          adapter.registerCommand('rectangle', new globalThis.DrawRectangleCommand(adapter));
          adapter.registerCommand('arc', new globalThis.DrawArcCommand(adapter));
          adapter.registerCommand('path', new globalThis.DrawPathCommand(adapter));
          adapter.registerCommand('curve', new globalThis.DrawCurveCommand(adapter));
          adapter.registerCommand('circle', new globalThis.DrawCircleCommand(adapter));
          adapter.registerCommand('capsule', new globalThis.DrawCapsuleCommand(adapter));
          adapter.registerCommand('move', new globalThis.MoveElementCommand(adapter));
          adapter.registerCommand('rotate', new globalThis.RotateElementCommand(adapter));
          adapter.registerCommand('scale', new globalThis.ScaleElementCommand(adapter));
          adapter.registerCommand('delete', new globalThis.DeleteElementCommand(adapter));
          ensureEventHandlers();
          toolsLoaded = true;
        }
        const initialTool = toolOptions.initialTool !== undefined ? toolOptions.initialTool : 'rectangle';
        adapter.setCommandByName(initialTool);
        return true;
      };

      if (wantTools) {
        await loadTools({ initialTool: options.initialTool || 'rectangle' });
      }

      return {
        accuDraw,
        logic,
        adapter,
        threeDView,
        setPlane(planeType) {
          adapter.setDrawingPlane(planeType);
        },
        setOrigin(pt) {
          adapter.setOrigin(pt);
        },
        setMode(mode) {
          if (logic) logic.setMode(mode);
        },
        setSquircle(t) {
          accuDraw.setSquircleAnimated(t, 0);
        },
        toggleLock(axis) {
          if (logic) logic.toggleLock(axis);
        },
        setViewMode(mode) {
          return adapter.setViewControlMode(mode);
        },
        getViewMode() {
          return adapter.viewControlMode;
        },
        setWheelZoomMode(mode) {
          return adapter.setWheelZoomMode(mode);
        },
        setUiVisible(visible) {
          if (visible && !accuDraw.ui && typeof globalThis.AccuDrawUi !== 'undefined') {
            accuDraw.ui = new globalThis.AccuDrawUi(accuDraw);
          }
          if (accuDraw.ui) {
            if (visible) accuDraw.ui.show();
            else accuDraw.ui.hide();
          }
        },
        async loadKeyboard(enable = true) {
          return await setupKeyboard(enable);
        },
        setKeyboardEnabled(enable) {
          adapter.keyboardEnabled = Boolean(enable);
          adapter.isKeystrokeCaptureActive = Boolean(enable);
          if (adapter.keyScope) {
            adapter.keyScope.setPaused(!enable);
          }
        },
        isKeyboardEnabled() {
          return Boolean(adapter.keyboardEnabled);
        },
        addKeyboardContainer(el) {
          if (adapter.keyScope && el) adapter.keyScope.addContainer(el);
        },
        async loadTools(toolOpts = {}) {
          return await loadTools(toolOpts);
        },
        areToolsLoaded() {
          return toolsLoaded;
        },
        setTool(name) {
          return adapter.setCommandByName(name);
        },
        setColor(c) {
          adapter.setColor(c);
        },
        setLineWidth(w) {
          adapter.setLineWidth(w);
        },
        clearElements() {
          while (adapter.cadElements.length > 0) {
            const el = adapter.cadElements.pop();
            if (el?.threejsObject) {
              threeApp.scene.remove(el.threejsObject);
              if (typeof globalThis.ElementOperations !== 'undefined' && globalThis.ElementOperations.disposeObject) {
                globalThis.ElementOperations.disposeObject(el.threejsObject);
              }
            }
          }
        },
        destroy() {
          try {
            if (adapter.activeCommand && typeof adapter.activeCommand.reset === 'function') {
              adapter.activeCommand.reset();
            }
          } catch (e) {}
          try {
            if (typeof globalThis.TentativePointHandler !== 'undefined') {
              globalThis.TentativePointHandler._clearTentativePoint(adapter, true);
            }
          } catch (e) {}
          try {
            if (eventHandlersBound && typeof globalThis.EventHandlers !== 'undefined') {
              globalThis.EventHandlers.removeEventListeners(adapter);
            }
          } catch (e) {}
          try {
            if (adapter.keyScope) {
              adapter.keyScope.destroy();
              adapter.keyScope = null;
            }
          } catch (e) {}
          try {
            if (threeApp.controls) {
              threeApp.controls.enabled = origControlsEnabled;
              if (origMouseButtons) threeApp.controls.mouseButtons = { ...origMouseButtons };
            }
          } catch (e) {}
          try { accuDraw.destroy(); } catch (e) {}
        }
      };
    }
  static resolveLibraryUrl(relPath) {
      const clean = String(relPath || '').replace(/^\/+/, '');
      if (typeof LunoLoader !== 'undefined' && typeof LunoLoader.resolveScriptUrl === 'function') {
        return LunoLoader.resolveScriptUrl(clean);
      }
      if (typeof window !== 'undefined' && window.location) {
        const host = window.location.hostname || '';
        if (host.endsWith('.github.io')) {
          const user = host.split('.')[0] || 'karmatics';
          return `https://${user}.github.io/${clean}`;
        }
        if (window.location.protocol === 'about:') {
          try {
            const pHost = window.parent?.location?.hostname || '';
            if (pHost.endsWith('.github.io')) {
              return `https://${pHost.split('.')[0] || 'karmatics'}.github.io/${clean}`;
            }
            if (window.parent?.location?.origin && window.parent.location.origin !== 'null') {
              return `${window.parent.location.origin}/${clean}`;
            }
          } catch (e) {}
          return `https://karmatics.github.io/${clean}`;
        }
      }
      return `/${clean}`;
    }
}

globalThis.AccuCadSlices = AccuCadSlices;
if (typeof module !== 'undefined' && module.exports) module.exports = AccuCadSlices;