class Main {
  constructor() {
    this.app = null;
    this.baseController = null;
    this.threeDView = null;
  }

  _exposeGlobals(threeDView, baseController) {
    if (DebugConfig.exposeThreeDView) globalThis.threeDView = threeDView;
    if (DebugConfig.exposeBaseController)
      globalThis.baseController = baseController;
  }

  async run(env, options = {}) {
            console.log('[accuCad] run() invoked.');
            if (this.rootElement) this.destroy();

            if (!env || !env.container) {
              throw new Error(
                '[accuCad] run() requires an environment object with a valid container.'
              );
            }

            const opts = Object.assign({
              showSidePanel: true,
              showCompass: true,
              showCompassUi: true,
              cameraPos: { x: 4.2, y: 3.4, z: 5.8 },
              target: [0, 0.7, 0],
              background: 0x090d16,
              enableControls: false,
              presetGeometry: null,
              initialTool: 'orbit',
              initialPlane: 'top',
              squircle: 0.35,
              compassSize: 0.85
            }, env, options);

            const parentElement = env.container;
            this.rootElement = parentElement;
            this._animatedObjects = [];
            this._legoInstances = [];
            this._dropInAssets = [];
            this._inspector = null;
            this._lastAnimTime = performance.now();

            const resetScroll = () => {
              if (this.rootElement) {
                this.rootElement.scrollLeft = 0;
                this.rootElement.scrollTop = 0;
              }
            };

            this.rootElement.addEventListener('scroll', resetScroll);
            this._scrollResetHandler = resetScroll;

            const layoutWrapper = document.createElement('div');
            layoutWrapper.id = 'accucad-layout-wrapper';
            layoutWrapper.style.cssText =
              'display: flex; flex-direction: row; width: 100%; height: 100%; overflow: hidden; position: relative;';
            parentElement.appendChild(layoutWrapper);
            this.layoutWrapper = layoutWrapper;

            const canvasId = 'accucad-canvas-' + Math.random().toString(36).slice(2);
            const canvasContainer = document.createElement('div');
            canvasContainer.id = canvasId;
            canvasContainer.style.cssText =
              'flex-grow: 1; width: 100%; height: 100%; position: relative; overflow: hidden;';
            layoutWrapper.appendChild(canvasContainer);
            this.canvasContainer = canvasContainer;

            if (
              !parentElement._vibesAppResizeObserver &&
              typeof ResizeObserver !== 'undefined'
            ) {
              const ro = new ResizeObserver((entries) => {
                for (const entry of entries) {
                  if (this.app && typeof this.app.resize === 'function') {
                    this.app.resize(entry.contentRect.width, entry.contentRect.height);
                  }
                }
              });
              ro.observe(canvasContainer);
              parentElement._vibesAppResizeObserver = ro;
            }

            const staticClasses = [
              'CameraOrbitAnimator',
              'DebugConfig',
              'ElementOperations',
              'ModelLoader',
              'TentativePointHandler',
              'ViewControlsManager',
              'ViewManipulator',
            ];
            for (const clsName of staticClasses) {
              const cls = window[clsName] || globalThis[clsName];
              if (cls && typeof cls.initStatics === 'function') cls.initStatics();
            }

            if (typeof PopupBox !== 'undefined' && typeof PopupBox.init === 'function') {
              PopupBox.init();
            }

            this.app = new ThreeJSLoader(canvasId, {
              cameraPos: opts.cameraPos,
              enableControls: opts.enableControls,
              useThickLines: true,
              commonLoaders: true,
              environment: false,
              lighting: true,
              onUpdate: () => this._onUpdate?.(),
            });

            await this.app.init(canvasContainer);
            this.app.onUpdateCallback = () => this._onUpdate?.();

            this.THREE = this.app.THREE || window.THREE;
            if (this.app.scene) {
              this.app.scene.background = new this.THREE.Color(opts.background);
              this._setupStudioEnv(this.THREE, this.app.renderer, this.app.scene);
            }

            const target = new this.THREE.Vector3(...opts.target);
            this.app.camera.lookAt(target);

            this.threeDView = {
              scene: opts.sharedScene || this.app.scene,
              camera: this.app.camera,
              renderer: this.app.renderer,
              target: target,
              envRotation: 0,
            };

            if (opts.sharedController) {
              this.baseController = opts.sharedController;
            } else {
              this.baseController = new BaseController(
                this.threeDView,
                this.app.renderer.domElement
              );
              ControllerSetup.initializeController(
                this.baseController,
                this.threeDView.scene,
                { showUi: opts.showCompassUi === true }
              );
            }

            this._exposeGlobals(this.threeDView, this.baseController);

            if (typeof CameraOrbitAnimator !== 'undefined') {
              CameraOrbitAnimator.setDependencies(this.threeDView);
            }
            if (typeof ViewManipulator !== 'undefined') {
              ViewManipulator.setDependencies(this.threeDView);
            }

            if (opts.showSidePanel && typeof SidePanel !== 'undefined') {
              const sidePanelEnv = { container: layoutWrapper };
              this.sidePanel = new SidePanel('left', 260, sidePanelEnv);

              this.sidePanel.toolsSection = this.sidePanel.addSection(
                'tools',
                'Tools & Planes',
                true
              );
              this.sidePanel.toolSettingsSection = this.sidePanel.addSection(
                'setup',
                'Tool Settings',
                true
              );
              this.sidePanel.legoSection = this.sidePanel.addSection(
                'lego',
                'Assemblies, Props & Inspect',
                true
              );
              this.sidePanel.compassSection = this.sidePanel.addSection(
                'compass',
                'Compass Controls',
                false
              );
              this.sidePanel.p2pSection = this.sidePanel.addSection(
                'p2p',
                'Touch Controller (P2P)',
                false
              );

              this.baseController.sidePanel = this.sidePanel;
              this.baseController.keyScope?.addContainer?.(this.sidePanel.element);
              layoutWrapper.insertBefore(this.sidePanel.element, canvasContainer);

              this._setupToolsAndPlanesUI();
              this._setupToolSettingsWatcher();
              this._setupLegoPanelUI();

              if (typeof ViewControlsManager !== 'undefined') {
                ViewControlsManager.init(
                  this.baseController,
                  this.threeDView,
                  this.sidePanel.compassSection
                );
              }

              if (typeof P2PConnector !== 'undefined') {
                this.baseController.p2pConnector = new P2PConnector(this.baseController);
                this.baseController.p2pConnector.renderControls(this.sidePanel.p2pSection);
              }

              if (typeof CadStorageManager !== 'undefined') {
                this.storageManager = new CadStorageManager(this.baseController);
                this.storageManager.renderUI();
              }

              const panelToggleBtn = document.createElement('button');
              panelToggleBtn.textContent = '☰ Panel';
              panelToggleBtn.style.cssText =
                'position:absolute; top:10px; left:10px; z-index:100; padding:5px 10px; background:rgba(15,23,42,0.85); color:#38bdf8; border:1px solid rgba(56,189,248,0.4); border-radius:6px; font-family:monospace; font-size:11px; font-weight:bold; cursor:pointer;';
              panelToggleBtn.onclick = () => {
                if (this.sidePanel) {
                  this.sidePanel.toggle(!this.sidePanel.isOpen);
                }
              };
              canvasContainer.appendChild(panelToggleBtn);

              this.sidePanel.open();
            } else {
              this.sidePanel = null;
            }

            if (this.baseController.accuDraw) {
              this.baseController.accuDraw.update({
                squircleAmount: opts.squircle,
                center: opts.compassCenter || [0, 0, 0],
                color: opts.compassColor || 0x00f2fe,
                size: opts.compassSize
              });
            }

            this._setupModeAndSelectionHUD();

            if (opts.initialPlane) {
              this.baseController.setDrawingPlane(opts.initialPlane);
            }
            if (opts.initialTool) {
              this.baseController.setCommandByName(opts.initialTool);
            }

            if (opts.presetGeometry === 'bracket') {
              if (typeof RectangleElement !== 'undefined') {
                const rect = new RectangleElement([-1.2, -0.8, 0], [1.2, 0.8, 0], [
                  [1, 0, 0], [0, 0, -1], [0, 1, 0]
                ]);
                rect.color = '#38bdf8';
                this.baseController.cadElements.push(rect);
                ElementOperations.rebuildPermanentVisual(this.baseController, rect);

                const box3d = new RectangleElement([0.4, 0.4, 0], [1.6, 1.4, 0.9], [
                  [1, 0, 0], [0, 1, 0], [0, 0, 1]
                ]);
                box3d.color = '#10b981';
                this.baseController.cadElements.push(box3d);
                ElementOperations.rebuildPermanentVisual(this.baseController, box3d);
              }
            } else if (opts.presetGeometry === 'primitives' && typeof Simple3dShapes !== 'undefined') {
              Simple3dShapes.buildPrimitives(this.app, this.threeDView.scene);
            }

            BaseController.activeController = this.baseController;

            const initialRect = parentElement.getBoundingClientRect();
            if (initialRect.width > 0 && initialRect.height > 0) {
              this.app.resize(initialRect.width, initialRect.height);
            }

            console.log('[accuCad] Application initialized successfully.');
            return this;
          }
  destroy() {
        console.log('[accuCad] destroy() called.');

        if (this._inspector && typeof this._inspector.destroy === 'function') {
          try { this._inspector.destroy(); } catch (e) {}
          this._inspector = null;
        }

        if (Array.isArray(this._dropInAssets)) {
          this._dropInAssets.forEach((a) => {
            try { a.destroy(); } catch (e) {}
          });
          this._dropInAssets = [];
        }

        if (Array.isArray(this._legoInstances)) {
          this._legoInstances.forEach((inst) => {
            try { inst.destroy?.(); } catch (e) {}
          });
          this._legoInstances = [];
        }
        this._animatedObjects = [];

        if (this.baseController && this.baseController.p2pConnector) {
          try {
            this.baseController.p2pConnector.destroy();
          } catch (e) {}
        }

        if (this.baseController && this.baseController._helpDialog) {
          try {
            this.baseController._helpDialog.close();
          } catch (e) {}
          this.baseController._helpDialog = null;
        }

        if (typeof CameraOrbitAnimator !== 'undefined') {
          try {
            CameraOrbitAnimator.stop();
          } catch (e) {}
        }

        if (this.baseController && typeof EventHandlers !== 'undefined' && EventHandlers.removeEventListeners) {
          try {
            EventHandlers.removeEventListeners(this.baseController);
          } catch (e) {}
        }

        if (this.baseController && this.baseController.keyScope && typeof this.baseController.keyScope.destroy === 'function') {
          try {
            this.baseController.keyScope.destroy();
          } catch (e) {}
          this.baseController.keyScope = null;
        }

        if (this.app && typeof this.app.destroy === 'function') {
          this.app.destroy();
        }

        if (this.sidePanel && typeof this.sidePanel.destroy === 'function') {
          try {
            this.sidePanel.destroy();
          } catch (e) {}
          this.sidePanel = null;
        }

        if (this.canvasContainer) {
          this.canvasContainer.remove();
        }

        if (this.layoutWrapper) {
          this.layoutWrapper.remove();
        }

        if (typeof ViewControlsManager !== 'undefined') {
          try {
            ViewControlsManager.destroy();
          } catch (e) {}
        }

        if (this.baseController) {
          if (
            this.baseController.accuDrawDiagnostics &&
            this.baseController.accuDrawDiagnostics.dialog
          ) {
            try {
              this.baseController.accuDrawDiagnostics.dialog.close();
            } catch (e) {}
          }
          if (
            this.baseController.accuDrawTestHarness &&
            typeof this.baseController.accuDrawTestHarness.destroy === 'function'
          ) {
            try {
              this.baseController.accuDrawTestHarness.destroy();
            } catch (e) {}
          }
          if (this.baseController.accuDraw && this.baseController.accuDraw.ui) {
            if (typeof this.baseController.accuDraw.ui.destroy === 'function') {
              try {
                this.baseController.accuDraw.ui.destroy();
              } catch (e) {}
            } else {
              try {
                this.baseController.accuDraw.ui.hide();
              } catch (e) {}
            }
          }
        }

        this.storageManager = null;
        this.rootElement = null;
        this.canvasContainer = null;
        this.layoutWrapper = null;
        this.app = null;
        this.baseController = null;
        this.threeDView = null;
      }
  _setupToolSettingsWatcher() {
    this.toolSliders = {};
    const render = () => {
      if (!this.sidePanel || !this.sidePanel.toolSettingsSection) return;
      this.sidePanel.toolSettingsSection.innerHTML = '';
      this.toolSliders = {};

      const controller = this.baseController;
      if (!controller) return;

      const activeCmd = controller.activeCommand;
      const cmdName = activeCmd
        ? activeCmd.constructor
          ? activeCmd.constructor.name
          : 'Unknown'
        : 'None';

      const friendlyNames = {
        DrawRectangleCommand: 'Rectangle Tool',
        DrawArcCommand: 'Arc Tool',
        DrawPathCommand: 'Rounding Tool',
        DrawCurveCommand: 'On-Curve Spline Tool',
        DrawCircleCommand: 'Circle Tool',
        DrawCapsuleCommand: 'Capsule Tool',
        DeleteElementCommand: 'Delete Tool',
        MoveElementCommand: 'Move Element Tool',
        RotateElementCommand: 'Rotate Element Tool',
        ScaleElementCommand: 'Scale Element Tool'
      };
      const displayName =
        friendlyNames[cmdName] || cmdName.replace('Command', ' Tool');

      if (
        this.sidePanel.sectionObjects &&
        this.sidePanel.sectionObjects['setup']
      ) {
        this.sidePanel.sectionObjects['setup'].header.textContent = displayName;
      }

      const showGlobalSettings = !activeCmd || !activeCmd.excludeGlobalSettings;

      if (showGlobalSettings) {
        const colorContainer = document.createElement('div');
        colorContainer.style.cssText =
          'display: flex; align-items: center; justify-content: space-between; padding: 4px 0; margin-bottom: 8px;';

        const colorLabel = document.createElement('div');
        colorLabel.style.cssText =
          'font-size: 11px; color: #aaa; text-transform: uppercase; font-weight: bold;';
        colorLabel.textContent = 'Drawing Color';

        const swatch = document.createElement('div');
        swatch.className = 'drawing-color-swatch-picker';
        swatch.style.cssText = `width: 42px; height: 20px; border-radius: 4px; background-color: ${
          controller.currentColor || '#00ff00'
        }; border: 1px solid #555; cursor: pointer; box-shadow: 0 1px 3px rgba(0,0,0,0.5);`;

        controller.colorSwatchPicker = swatch;

        swatch.onclick = (e) => {
          e.stopPropagation();
          const picker = new ColorPicker();
          picker.openSmartPicker(
            swatch,
            controller.currentColor || '#00ff00',
            (newColor) => {
              swatch.style.backgroundColor = newColor;
              controller.setColor(newColor);
              controller.refreshMousePosition();
            }
          );
        };

        colorContainer.appendChild(colorLabel);
        colorContainer.appendChild(swatch);
        this.sidePanel.toolSettingsSection.appendChild(colorContainer);

        const widthSlider = new SliderControl({
          label: 'line thickness',
          min: 1,
          max: 20,
          initialValue: controller.lineWidth || 2,
          showValue: true,
          callback: (val) => {
            controller.setLineWidth(Math.round(val));
            controller.refreshMousePosition();
          },
        });
        this.sidePanel.toolSettingsSection.appendChild(widthSlider.container);
        this.toolSliders['lineWidth'] = widthSlider;
      }

      // Dynamic command settings (sliders and checkboxes declared by the active command)
      const hasCustomSettings = activeCmd && typeof activeCmd.getCommandSettings === 'function';

      if (hasCustomSettings) {
        const customSettings = activeCmd.getCommandSettings();
        customSettings.forEach((setting) => {
          if (setting.type === 'checkbox') {
            const row = document.createElement('div');
            row.className = 'tool-setting-checkbox-row';
            row.style.cssText = 'display: flex; align-items: center; justify-content: space-between; padding: 6px 0; margin-bottom: 4px;';

            const label = document.createElement('div');
            label.style.cssText = 'font-size: 11px; color: #aaa; text-transform: uppercase; font-weight: bold;';
            label.textContent = setting.label;

            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = !!setting.value;
            input.setAttribute('tabindex', '-1');
            input.style.cssText = 'cursor: pointer; width: 16px; height: 16px; accent-color: #00e676;';
            input.onchange = (e) => {
              setting.callback(e.target.checked);
            };

            input.addEventListener('focus', () => {
              input.blur();
              controller.domElement.focus();
            });

            row.appendChild(label);
            row.appendChild(input);
            this.sidePanel.toolSettingsSection.appendChild(row);
          } else if (setting.type === 'slider') {
            const slider = new SliderControl({
              label: setting.label,
              min: setting.min !== undefined ? setting.min : 0.1,
              max: setting.max !== undefined ? setting.max : 2.0,
              step: setting.step !== undefined ? setting.step : 0.05,
              initialValue: setting.value !== undefined ? setting.value : 0.5,
              showValue: true,
              directEntry: true,
              callback: (val) => {
                setting.callback(val);
              }
            });
            this.sidePanel.toolSettingsSection.appendChild(slider.container);
            this.toolSliders[setting.id] = slider;
          }
        });
      }

      controller.toolSliders = this.toolSliders;

      if (
        window.ViewControlsManager &&
        window.ViewControlsManager.instance &&
        typeof window.ViewControlsManager.instance._updateSlidersHighlighting === 'function'
      ) {
        window.ViewControlsManager.instance._updateSlidersHighlighting();
      }
    };

    window.addEventListener('accucad-tool-changed', () => {
      render();
    });

    render();
  }

  _setupToolsAndPlanesUI() {
          if (!this.sidePanel || !this.sidePanel.toolsSection) return;
          const container = this.sidePanel.toolsSection;
          container.innerHTML = '';

          const tools = [
            { id: 'orbit', label: '🖱️ View/Pose' },
            { id: 'pull', label: '✨ Sculpt/Pull' },
            { id: 'rectangle', label: 'Rect' },
            { id: 'path', label: 'Path' },
            { id: 'curve', label: 'Curve' },
            { id: 'circle', label: 'Circle' },
            { id: 'arc', label: 'Arc' },
            { id: 'capsule', label: 'Capsule' },
            { id: 'move', label: 'Move' },
            { id: 'rotate', label: 'Rotate' },
            { id: 'scale', label: 'Scale' },
            { id: 'delete', label: 'Delete' }
          ];

          const planes = [
            { id: 'top', label: 'T: Top' },
            { id: 'front', label: 'F: Front' },
            { id: 'side', label: 'S: Side' },
            { id: 'view', label: 'V: View' }
          ];

          const toolLabel = document.createElement('div');
          toolLabel.style.cssText = 'font-size:10px; color:#94a3b8; font-weight:bold; text-transform:uppercase; margin-bottom:4px;';
          toolLabel.textContent = 'Drawing & Modify Tools';
          container.appendChild(toolLabel);

          const toolGrid = document.createElement('div');
          toolGrid.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:4px; margin-bottom:8px;';

          const toolBtns = {};
          const updateActiveToolHighlight = () => {
            const activeCmd = this.baseController?.activeCommand;
            Object.entries(toolBtns).forEach(([id, btn]) => {
              const isCur = id === 'orbit'
                ? !activeCmd
                : this.baseController?.commands[id] === activeCmd;
              btn.style.background = isCur ? 'rgba(0, 230, 118, 0.2)' : '#161b22';
              btn.style.borderColor = isCur ? '#00e676' : '#30363d';
              btn.style.color = isCur ? '#00ff66' : '#c9d1d9';
            });
          };

          tools.forEach((t) => {
            const btn = document.createElement('button');
            btn.textContent = t.label;
            btn.style.cssText = 'padding:5px 4px; background:#161b22; color:#c9d1d9; border:1px solid #30363d; border-radius:4px; font-family:monospace; font-size:10.5px; font-weight:bold; cursor:pointer;';
            btn.onclick = async () => {
              if (t.id === 'pull' && !this.baseController.commands.pull && typeof globalThis.CadModules !== 'undefined') {
                btn.textContent = '⏳ Loading...';
                try {
                  const PullCls = await globalThis.CadModules.loadToolSlice('pull');
                  const pullCmd = new PullCls(this.baseController, {
                    onDeform: (mesh) => {
                      let cur = mesh;
                      while (cur) {
                        if (cur.userData?.humanInstance) {
                          cur.userData.humanInstance.inspector?.redrawOverlay?.();
                          break;
                        }
                        cur = cur.parent;
                      }
                    }
                  });
                  this.baseController.registerCommand('pull', pullCmd);
                } catch (e) {
                  btn.textContent = t.label;
                  return;
                }
                btn.textContent = t.label;
              }
              this.baseController.setCommandByName(t.id);
              updateActiveToolHighlight();
            };
            toolBtns[t.id] = btn;
            toolGrid.appendChild(btn);
          });
          container.appendChild(toolGrid);

          const navRow = document.createElement('div');
          navRow.style.cssText = 'display:flex; gap:3px; margin-bottom:8px;';
          const makeNavBtn = (mode, lbl, title) => {
            const b = document.createElement('button');
            b.textContent = lbl;
            b.title = title;
            b.style.cssText = 'flex:1; padding:4px 2px; background:#161b22; color:#94a3b8; border:1px solid #30363d; border-radius:4px; font-family:monospace; font-size:9.5px; cursor:pointer;';
            b.onclick = () => {
              this.baseController.viewControlMode = mode;
              syncNav();
              this._syncModePill?.();
            };
            return b;
          };
          const bMod = makeNavBtn('modifiers', 'Alt/Shift', 'Classic AccuCad: Alt+Drag=Orbit, Shift+Drag=Pan, Wheel=Zoom');
          const bSmartBg = makeNavBtn('smart-background', 'Smart BG', 'Drag empty background to Orbit/Pan; click/drag items directly');
          const bDrag = makeNavBtn('smart-drag', 'Drag:Orbit', 'Click=Place Point, Drag anywhere=Orbit, R-Drag=Pan');
          const syncNav = () => {
            const cur = this.baseController.viewControlMode || 'modifiers';
            [
              [bMod, 'modifiers'],
              [bSmartBg, 'smart-background'],
              [bDrag, 'smart-drag']
            ].forEach(([b, m]) => {
              b.style.borderColor = cur === m ? '#38bdf8' : '#30363d';
              b.style.color = cur === m ? '#38bdf8' : '#94a3b8';
            });
          };
          syncNav();
          navRow.append(bMod, bSmartBg, bDrag);
          container.appendChild(navRow);

          const planeLabel = document.createElement('div');
          planeLabel.style.cssText = 'font-size:10px; color:#94a3b8; font-weight:bold; text-transform:uppercase; margin-bottom:4px;';
          planeLabel.textContent = 'Construction Plane';
          container.appendChild(planeLabel);

          const planeGrid = document.createElement('div');
          planeGrid.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:4px; margin-bottom:8px;';

          planes.forEach((p) => {
            const btn = document.createElement('button');
            btn.textContent = p.label;
            btn.style.cssText = 'padding:5px 4px; background:#161b22; color:#38bdf8; border:1px solid #30363d; border-radius:4px; font-family:monospace; font-size:11px; font-weight:bold; cursor:pointer;';
            btn.onclick = () => {
              this.baseController.setDrawingPlane(p.id);
            };
            planeGrid.appendChild(btn);
          });
          container.appendChild(planeGrid);

          const camLabel = document.createElement('div');
          camLabel.style.cssText = 'font-size:10px; color:#94a3b8; font-weight:bold; text-transform:uppercase; margin-bottom:4px;';
          camLabel.textContent = 'Camera Views';
          container.appendChild(camLabel);

          const camRow = document.createElement('div');
          camRow.style.cssText = 'display:flex; gap:3px;';
          [
            ['iso', '3/4'],
            ['top', 'Top'],
            ['front', 'Front'],
            ['side', 'Side'],
            ['fit', 'Fit'],
          ].forEach(([vKey, vLabel]) => {
            const b = document.createElement('button');
            b.textContent = vLabel;
            b.style.cssText = 'flex:1; padding:4px 2px; background:#161b22; color:#cbd5e1; border:1px solid #30363d; border-radius:4px; font-family:monospace; font-size:10px; cursor:pointer;';
            b.onclick = () => this._setCameraView(vKey);
            camRow.appendChild(b);
          });
          container.appendChild(camRow);

          window.addEventListener('accucad-tool-changed', updateActiveToolHighlight);
          updateActiveToolHighlight();
        }
  _onUpdate() {
          const now = performance.now();
          const dt = Math.min(0.05, Math.max(0, (now - (this._lastAnimTime || now)) * 0.001));
          this._lastAnimTime = now;

          const stepped = new Set();
          if (this.baseController && Array.isArray(this.baseController.cadElements)) {
            for (const el of this.baseController.cadElements) {
              const inst = el?.controllerRef;
              if (inst && !stepped.has(inst) && typeof inst.stepAnimation === 'function') {
                stepped.add(inst);
                inst.stepAnimation(dt);
              }
            }
          }
          if (Array.isArray(this._animatedObjects)) {
            for (const obj of this._animatedObjects) {
              if (obj && !stepped.has(obj) && typeof obj.stepAnimation === 'function') {
                stepped.add(obj);
                obj.stepAnimation(dt);
              }
            }
          }

          if (this._inspector && this._inspector.isOpen) {
            this._inspector.redrawOverlay();
          }
        }

  async _setupLegoPanelUI() {
            if (!this.sidePanel || !this.sidePanel.legoSection) return;
            const container = this.sidePanel.legoSection;
            container.innerHTML = '';

            const statusEl = document.createElement('div');
            statusEl.style.cssText = 'font-size:10px; color:#8b949e; font-family:monospace; margin-bottom:6px;';
            statusEl.textContent = 'Discovering Lego 3D apps...';

            const appsRow = document.createElement('div');
            appsRow.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:4px; margin-bottom:8px;';

            const activeControlsBox = document.createElement('div');
            activeControlsBox.style.cssText = 'display:flex; flex-direction:column; gap:5px; margin-bottom:8px;';

            const btnInspect = document.createElement('button');
            btnInspect.textContent = '🔍 Wireframe & 4-View Capture';
            btnInspect.style.cssText = 'width:100%; padding:5px 6px; margin-bottom:6px; background:#0f2d38; color:#00f2fe; border:1px solid #00f2fe66; border-radius:4px; font-family:monospace; font-size:10.5px; font-weight:bold; cursor:pointer;';
            btnInspect.onclick = async () => {
              if (typeof globalThis.GeometryInspector === 'undefined' && typeof globalThis.CadModules !== 'undefined') {
                await globalThis.CadModules._loadScriptOnce({ lib: 'Library/GeometryInspector.js', cls: 'GeometryInspector' });
              }
              if (typeof globalThis.GeometryInspector === 'undefined') {
                statusEl.textContent = 'GeometryInspector unavailable.';
                return;
              }
              if (!this._inspector) {
                this._inspector = new globalThis.GeometryInspector({
                  THREE: this.THREE,
                  scene: this.threeDView.scene,
                  camera: this.threeDView.camera,
                  renderer: this.app.renderer,
                  controls: { target: this.threeDView.target },
                  domElement: this.app.renderer.domElement,
                  targetRoot: this.threeDView.scene,
                  defaultScope: 'all',
                  defaultShadingMode: 'hiddenWhite',
                  showGridPoints: false,
                  showLabels: false,
                  meshFilter: (obj) => !obj.userData?.isCompassPart && obj.userData?.isPickable !== false
                });
              }
              this._inspector.toggle();
            };

            const dropPropBtn = document.createElement('button');
            dropPropBtn.textContent = '📦 Drop .glb Prop (Multi)';
            dropPropBtn.style.cssText = 'width:100%; padding:5px 6px; margin-bottom:6px; background:#161b22; color:#fbbf24; border:1px solid #fbbf2466; border-radius:4px; font-family:monospace; font-size:10.5px; font-weight:bold; cursor:pointer;';

            const propListEl = document.createElement('div');
            propListEl.style.cssText = 'display:flex; flex-direction:column; gap:4px;';

            dropPropBtn.onclick = async () => {
              if (typeof globalThis.DropInAsset === 'undefined' && typeof globalThis.CadModules !== 'undefined') {
                await globalThis.CadModules._loadScriptOnce({ lib: 'Library/DropInAsset.js', cls: 'DropInAsset' });
              }
              if (typeof globalThis.DropInAsset === 'undefined') {
                statusEl.textContent = 'DropInAsset unavailable.';
                return;
              }
              const fileInput = document.createElement('input');
              fileInput.type = 'file';
              fileInput.accept = '.glb,.gltf';
              fileInput.onchange = async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                statusEl.textContent = `Loading ${file.name}...`;
                const asset = new globalThis.DropInAsset({
                  THREE: this.THREE,
                  scene: this.threeDView.scene,
                  camera: this.threeDView.camera,
                  controls: { target: this.threeDView.target, update: () => {} },
                  modules: this.app.modules,
                  loaders: this.app.loaders,
                  _fetchAndRewrite: (u, t, d) => this.app._fetchAndRewrite(u, t, d)
                }, {
                  name: file.name,
                  targetLength: 1.4,
                  groundY: 0,
                  defaultRevealMode: 'solid',
                  onLoad: (info) => {
                    const pt = this.baseController.origin || [0, 0, 0];
                    asset.setPosition(pt[0], pt[1], pt[2]);
                    const el = this.baseController.addObject3D(asset.rootGroup, {
                      subType: 'glb',
                      label: info.fileName,
                      controllerRef: asset
                    });
                    this._dropInAssets.push(asset);
                    statusEl.textContent = `Spawned ${info.fileName} at origin.`;
                    const row = document.createElement('div');
                    row.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:3px 6px; background:#0d1117; border:1px solid #263042; border-radius:4px; font-size:10px; font-family:monospace;';
                    const lbl = document.createElement('span');
                    lbl.textContent = info.fileName;
                    lbl.style.cssText = 'overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#e2e8f0;';
                    const del = document.createElement('button');
                    del.textContent = '✕';
                    del.style.cssText = 'background:none; border:none; color:#f87171; cursor:pointer; font-size:11px;';
                    del.onclick = () => {
                      if (el) ElementOperations.deleteElement(el, this.baseController.cadElements);
                      else asset.destroy();
                      row.remove();
                    };
                    row.append(lbl, del);
                    propListEl.appendChild(row);
                  }
                });
                await asset.loadFile(file);
              };
              fileInput.click();
            };

            const finalizePlacedApp = (appName, Cls, placement) => {
              const isPlacementObj = placement && !Array.isArray(placement) && Array.isArray(placement.position);
              const p0Arr = isPlacementObj ? placement.position : (Array.isArray(placement) ? placement : [0, 0, 0]);

              const inst = new Cls();
              const root = inst.buildInto(this.THREE, this.threeDView.scene, {
                includeLights: false,
                includeGrid: false,
                scale: 1.0
              });
              if (!root) {
                statusEl.textContent = `${appName}.buildInto() returned null.`;
                return null;
              }

              root.position.set(0, 0, 0);
              root.quaternion.identity();
              root.scale.setScalar(1.0);
              root.updateMatrixWorld(true);
              const box = new this.THREE.Box3().setFromObject(root);
              const minY = !box.isEmpty() && isFinite(box.min.y) ? box.min.y : 0;
              const naturalH = !box.isEmpty() ? Math.max(0.05, box.max.y - minY) : 1.0;

              let finalScale = appName.toLowerCase() === 'gears' ? 0.35 : 1.0;
              let dirY = new this.THREE.Vector3(0, 1, 0);
              let quat = new this.THREE.Quaternion();

              if (isPlacementObj) {
                if (placement.length > 0.02) {
                  finalScale = placement.length / naturalH;
                }
                if (Array.isArray(placement.dirY)) {
                  dirY.set(placement.dirY[0], placement.dirY[1], placement.dirY[2]).normalize();
                }
                if (placement.quaternion) {
                  quat.copy(placement.quaternion);
                }
              }

              const p0 = new this.THREE.Vector3(p0Arr[0], p0Arr[1], p0Arr[2]);
              const finalPos = p0.clone().addScaledVector(dirY, -minY * finalScale);

              if (typeof inst.setTransform === 'function') {
                const eul = new this.THREE.Euler().setFromQuaternion(quat, 'YXZ');
                const R2D = 180 / Math.PI;
                inst.setTransform({
                  position: { x: finalPos.x, y: finalPos.y, z: finalPos.z },
                  orientation: { x: eul.x * R2D, y: eul.y * R2D, z: eul.z * R2D },
                  scale: finalScale
                });
              } else {
                root.position.copy(finalPos);
                root.quaternion.copy(quat);
                root.scale.setScalar(finalScale);
                root.updateMatrixWorld(true);
              }

              const el = this.baseController.addObject3D(root, {
                subType: appName.toLowerCase(),
                label: appName,
                controllerRef: inst
              });
              this._legoInstances.push(inst);

              const card = document.createElement('div');
              card.style.cssText = 'display:flex; flex-direction:column; gap:4px; padding:5px; background:#0d1117; border:1px solid #263042; border-radius:4px; font-size:10px; font-family:monospace;';
              if (el) el._cardEl = card;
              const top = document.createElement('div');
              top.style.cssText = 'display:flex; justify-content:space-between; align-items:center;';
              const title = document.createElement('strong');
              title.textContent = `${appName} (${(naturalH * finalScale).toFixed(2)}m)`;
              title.style.color = '#38bdf8';
              const rmBtn = document.createElement('button');
              rmBtn.textContent = '✕';
              rmBtn.style.cssText = 'background:none; border:none; color:#f87171; cursor:pointer; font-size:11px;';
              rmBtn.onclick = () => {
                const idx = this._legoInstances.indexOf(inst);
                if (idx !== -1) this._legoInstances.splice(idx, 1);
                if (el) ElementOperations.deleteElement(el, this.baseController.cadElements);
                else if (typeof inst.destroy === 'function') inst.destroy();
                card.remove();
                if (this._selectedAssemblyEl === el) this._showAssemblyBar?.(null);
              };
              top.append(title, rmBtn);
              card.appendChild(top);

              const quickRow = document.createElement('div');
              quickRow.style.cssText = 'display:flex; gap:3px;';
              const mkMini = (lbl, fn) => {
                const b = document.createElement('button');
                b.textContent = lbl;
                b.style.cssText = 'flex:1; padding:2px 4px; font-size:9.5px; font-family:monospace; background:#161b22; color:#cbd5e1; border:1px solid #30363d; border-radius:3px; cursor:pointer;';
                b.onclick = fn;
                quickRow.appendChild(b);
                return b;
              };
              mkMini('✥ Move', () => {
                this.baseController.setCommandByName('move');
                this.baseController.commands.move?.beginOnElement?.(el, el.position);
              });
              mkMini('↻ Rot', () => {
                this.baseController.setCommandByName('rotate');
                this.baseController.commands.rotate?.beginOnElement?.(el, el.position);
              });
              card.appendChild(quickRow);

              if (appName.toLowerCase() === 'human' && typeof inst.attachEditor === 'function') {
                const editBtn = document.createElement('button');
                editBtn.textContent = '🎭 Edit Human Pose';
                editBtn.style.cssText = 'padding:3px 5px; font-size:10px; font-family:monospace; background:#161b22; color:#a5f3fc; border:1px solid #38bdf866; border-radius:3px; cursor:pointer;';
                editBtn.onclick = async () => {
                  if (!inst._editorAttached) {
                    editBtn.textContent = '⏳ Loading Editor...';
                    await globalThis.CadModules.loadAppSlice('human', 'editor');
                    this.baseController.setCommandByName('orbit');
                    inst.attachEditor({
                      THREE: this.THREE,
                      scene: this.threeDView.scene,
                      camera: this.threeDView.camera,
                      renderer: this.app.renderer,
                      controls: {
                        target: this.threeDView.target,
                        update: () => this.app.camera.lookAt(this.threeDView.target)
                      },
                      domElement: this.canvasContainer,
                      activeCommandGuard: () => Boolean(this.baseController?.activeCommand)
                    });
                    editBtn.textContent = '✓ Close Pose Editor';
                  } else {
                    inst.detachEditor();
                    editBtn.textContent = '🎭 Edit Human Pose';
                  }
                };
                card.appendChild(editBtn);
              }

              activeControlsBox.appendChild(card);
              statusEl.textContent = `Placed ${appName} at [${p0Arr.map(n => n.toFixed(2)).join(', ')}].`;

              this.baseController.setCommandByName('orbit');
              this._showAssemblyBar?.(el, p0Arr);
              return el;
            };

            const placeSliceAppWithAccuDraw = async (appName) => {
              if (typeof globalThis.CadModules === 'undefined') {
                statusEl.textContent = 'CadModules not loaded.';
                return;
              }
              statusEl.textContent = `Loading ${appName} multi-point placement...`;
              try {
                const [loaded, PlaceCls] = await Promise.all([
                  globalThis.CadModules.loadAppSlice(appName, 'viewer'),
                  this.baseController.commands.place
                    ? Promise.resolve(this.baseController.commands.place.constructor)
                    : globalThis.CadModules.loadToolSlice('place')
                ]);
                const Cls = loaded.mainClass;
                if (!Cls) {
                  statusEl.textContent = `Class for ${appName} not found.`;
                  return;
                }
                if (!this.baseController.commands.place) {
                  this.baseController.registerCommand('place', new PlaceCls(this.baseController));
                }
                const placeCmd = this.baseController.commands.place;
                this.baseController.setCommand(placeCmd);
                placeCmd.startPlacing({
                  appName,
                  buildPreview: () => {
                    if (typeof Cls.buildSkeletonPreview === 'function') {
                      return Cls.buildSkeletonPreview(this.THREE);
                    }
                    if (typeof Cls.buildWirePreview === 'function') {
                      return Cls.buildWirePreview(this.THREE, { scale: 1.0 });
                    }
                    try {
                      const tmpInst = new Cls();
                      const grp = new this.THREE.Group();
                      const built = tmpInst.buildInto(this.THREE, grp, {
                        includeLights: false,
                        includeGrid: false,
                        scale: 1.0
                      });
                      if (built) {
                        built.traverse((c) => {
                          if (c.isMesh && c.material) {
                            c.material = new this.THREE.MeshBasicMaterial({
                              color: 0x00f2fe,
                              wireframe: true,
                              transparent: true,
                              opacity: 0.48
                            });
                          }
                        });
                        grp.userData._previewInstance = tmpInst;
                        return grp;
                      }
                    } catch (e) {}
                    return null;
                  },
                  onPlace: (placement) => finalizePlacedApp(appName, Cls, placement)
                });
                statusEl.textContent = `Click base (P0) → draw Y-axis & height (P1) → aim facing (P2).`;
              } catch (err) {
                statusEl.textContent = `${appName} error: ${err.message}`;
              }
            };

            container.append(statusEl, appsRow, activeControlsBox, dropPropBtn, propListEl, btnInspect);

            const apps = typeof globalThis.CadModules !== 'undefined'
              ? await globalThis.CadModules.discoverApps()
              : [];
            const spawnable = apps.filter((a) => a.slices && a.slices.viewer && a.name !== 'accuCad');
            if (spawnable.length === 0) {
              statusEl.textContent = 'No slice-enabled 3D apps discovered.';
            } else {
              statusEl.textContent = `Place with AccuDraw (or ↗ open standalone):`;
              spawnable.forEach((a) => {
                const appDir = a.dir || a.name;
                const cell = document.createElement('div');
                cell.style.cssText = 'display:flex; gap:2px;';

                const b = document.createElement('button');
                b.textContent = `+ ${a.name}`;
                b.title = `Place ${a.name} with multi-point AccuDraw`;
                b.style.cssText = 'flex:1; padding:5px 4px; background:#161b22; color:#34d399; border:1px solid #34d39955; border-radius:4px 0 0 4px; font-family:monospace; font-size:10.5px; font-weight:bold; cursor:pointer;';
                b.onclick = () => placeSliceAppWithAccuDraw(appDir);

                const ext = document.createElement('button');
                ext.textContent = '↗';
                ext.title = `Open ${a.name} in its own standalone workspace`;
                ext.style.cssText = 'padding:5px 6px; background:#161b22; color:#94a3b8; border:1px solid #34d39955; border-left:none; border-radius:0 4px 4px 0; font-family:monospace; font-size:10px; cursor:pointer;';
                ext.onclick = () => {
                  const url = globalThis.CadModules.resolveUrl(`${appDir}/index.html`);
                  window.open(url, '_blank');
                };

                cell.append(b, ext);
                appsRow.appendChild(cell);
              });
            }
          }
  _setupStudioEnv(THREE, renderer, scene) {
      if (!THREE?.PMREMGenerator || !renderer || !scene) return;
      try {
        const envScene = new THREE.Scene();
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(12, 20, 14),
          new THREE.MeshBasicMaterial({ color: 0x18202c, side: THREE.BackSide })
        );
        envScene.add(dome);
        const addSoftbox = (w, h, col, pos) => {
          const m = new THREE.Mesh(
            new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
          );
          m.position.set(pos[0], pos[1], pos[2]);
          m.lookAt(0, 1, 0);
          envScene.add(m);
        };
        addSoftbox(8, 8, new THREE.Color(2.6, 2.5, 2.4), [0, 7.5, 0.5]);
        addSoftbox(4.5, 6, new THREE.Color(2.4, 2.2, 1.9), [6, 3.5, 4.5]);
        addSoftbox(4, 6, new THREE.Color(1.4, 1.8, 2.5), [-6, 3.0, 2.5]);
        addSoftbox(5, 5, new THREE.Color(1.9, 2.1, 2.5), [-2, 4.0, -6.5]);

        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const envRT = pmrem.fromScene(envScene, 0.04);
        scene.environment = envRT.texture;
        this.app._envTexture = envRT.texture;
        envScene.traverse((o) => {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        });
        pmrem.dispose();
      } catch (e) {}
    }

  _setupModeAndSelectionHUD() {
        if (!this.canvasContainer || !this.baseController) return;
        const bc = this.baseController;

        const pill = document.createElement('div');
        pill.style.cssText =
          'position:absolute; top:12px; right:12px; z-index:120; display:flex; align-items:center; gap:8px; padding:6px 11px; border-radius:999px; font-family:monospace; font-size:11px; backdrop-filter:blur(8px); user-select:none; transition:all 0.15s ease;';

        const pillDot = document.createElement('span');
        pillDot.style.cssText = 'width:8px; height:8px; border-radius:50%; flex-shrink:0;';

        const pillText = document.createElement('span');
        pillText.style.fontWeight = 'bold';

        const pillSub = document.createElement('span');
        pillSub.style.cssText = 'font-size:10px; opacity:0.8;';

        const pillBtn = document.createElement('button');
        pillBtn.style.cssText =
          'padding:2px 8px; border-radius:999px; border:1px solid rgba(255,255,255,0.2); background:rgba(255,255,255,0.08); color:#fff; font-family:monospace; font-size:10px; font-weight:bold; cursor:pointer;';

        pill.append(pillDot, pillText, pillSub, pillBtn);
        this.canvasContainer.appendChild(pill);
        this._modePillEl = pill;

        const toolLabels = {
          DrawRectangleCommand: 'RECTANGLE',
          DrawPathCommand: 'LINE / PATH',
          DrawCurveCommand: 'CURVE',
          DrawCircleCommand: 'CIRCLE',
          DrawArcCommand: 'ARC',
          DrawCapsuleCommand: 'CAPSULE',
          MoveElementCommand: 'MOVE',
          RotateElementCommand: 'ROTATE',
          ScaleElementCommand: 'SCALE',
          DeleteElementCommand: 'DELETE',
          PullSurfacePointCommand: 'SCULPT / PULL',
          PlaceAssemblyCommand: 'PLACE ASSEMBLY',
        };

        const syncModePill = () => {
          const cmd = bc.activeCommand;
          for (const inst of this._legoInstances || []) {
            if (inst?.gizmo) inst.gizmo.refresh();
          }
          if (!cmd) {
            pill.style.background = 'rgba(15, 23, 42, 0.86)';
            pill.style.border = '1px solid rgba(148, 163, 184, 0.45)';
            pill.style.color = '#e2e8f0';
            pillDot.style.background = '#34d399';
            pillDot.style.boxShadow = '0 0 6px #34d399';
            pillText.textContent = 'VIEW / POSE MODE';
            pillSub.textContent = 'Drag=Orbit • R-Drag=Pan • Wheel=Zoom • Click item=Edit';
            pillBtn.textContent = '🧭 AccuDraw';
            pillBtn.onclick = () => bc.setCommandByName(this._lastDrawTool || 'rectangle');
          } else {
            const clsName = cmd.constructor?.name || '';
            const name = toolLabels[clsName] || clsName.replace('Command', '').toUpperCase();
            if (clsName && clsName !== 'PlaceAssemblyCommand') {
              const matchKey = Object.keys(bc.commands || {}).find((k) => bc.commands[k] === cmd);
              if (matchKey) this._lastDrawTool = matchKey;
            }
            pill.style.background = 'rgba(8, 28, 42, 0.90)';
            pill.style.border = '1px solid rgba(0, 242, 254, 0.65)';
            pill.style.color = '#e0faff';
            pillDot.style.background = '#00f2fe';
            pillDot.style.boxShadow = '0 0 8px #00f2fe';
            pillText.textContent = `🧭 ACCUDRAW: ${name}`;
            pillSub.textContent = bc.viewControlMode === 'modifiers'
              ? 'Alt+Drag=Orbit • Shift+Drag=Pan • L+R=Snap'
              : (bc.viewControlMode === 'smart-background' ? 'Drag BG=Orbit • L+R=Snap' : 'Drag=Orbit • L+R=Snap');
            pillBtn.textContent = '✕ View Mode';
            pillBtn.onclick = () => bc.setCommandByName('orbit');
          }
        };

        window.addEventListener('accucad-tool-changed', syncModePill);
        syncModePill();
        this._syncModePill = syncModePill;

        const actionBar = document.createElement('div');
        actionBar.style.cssText =
          'position:absolute; bottom:16px; left:50%; transform:translateX(-50%); z-index:125; display:none; align-items:center; gap:6px; padding:7px 12px; border-radius:12px; background:rgba(13, 17, 23, 0.94); border:1px solid rgba(56, 189, 248, 0.55); box-shadow:0 8px 28px rgba(0,0,0,0.6); font-family:monospace; font-size:11px; color:#e2e8f0;';
        this.canvasContainer.appendChild(actionBar);
        this._assemblyActionBar = actionBar;

        const showAssemblyBar = (el, hitPoint = null) => {
          this._selectedAssemblyEl = el;
          actionBar.innerHTML = '';
          if (!el) {
            actionBar.style.display = 'none';
            return;
          }

          const label = document.createElement('span');
          label.textContent = `${el.label || el.subType || 'Assembly'}:`;
          label.style.cssText = 'color:#38bdf8; font-weight:bold; margin-right:2px;';
          actionBar.appendChild(label);

          const mkBtn = (txt, col, onClick) => {
            const b = document.createElement('button');
            b.textContent = txt;
            b.style.cssText = `padding:4px 8px; border-radius:6px; border:1px solid ${col}66; background:#161b22; color:${col}; font-family:monospace; font-size:10.5px; font-weight:bold; cursor:pointer;`;
            b.onclick = onClick;
            actionBar.appendChild(b);
            return b;
          };

          if (el.subType === 'human' && el.controllerRef && typeof el.controllerRef.attachEditor === 'function') {
            const isEditing = Boolean(el.controllerRef._editorAttached);
            mkBtn(isEditing ? '✓ Done Posing' : '🎭 Edit Pose', '#a5f3fc', async () => {
              if (!el.controllerRef._editorAttached) {
                await globalThis.CadModules.loadAppSlice('human', 'editor');
                bc.setCommandByName('orbit');
                el.controllerRef.attachEditor({
                  THREE: this.THREE,
                  scene: this.threeDView.scene,
                  camera: this.threeDView.camera,
                  renderer: this.app.renderer,
                  controls: {
                    target: this.threeDView.target,
                    update: () => this.app.camera.lookAt(this.threeDView.target)
                  },
                  domElement: this.canvasContainer,
                  activeCommandGuard: () => Boolean(bc.activeCommand),
                });
              } else {
                el.controllerRef.detachEditor();
              }
              showAssemblyBar(el, hitPoint);
            });
          }

          if (el.subType === 'gears' && el.controllerRef) {
            mkBtn(el.controllerRef.isPaused ? '▶ Spin' : '⏸ Pause', '#fbbf24', () => {
              el.controllerRef.isPaused = !el.controllerRef.isPaused;
              showAssemblyBar(el, hitPoint);
            });
          }

          mkBtn('✥ Move', '#34d399', () => {
            bc.setCommandByName('move');
            bc.commands.move?.beginOnElement?.(el, hitPoint || el.position);
            actionBar.style.display = 'none';
          });

          mkBtn('↻ Rotate', '#38bdf8', () => {
            bc.setCommandByName('rotate');
            bc.commands.rotate?.beginOnElement?.(el, el.position);
            actionBar.style.display = 'none';
          });

          mkBtn('⤢ Scale', '#c084fc', () => {
            bc.setCommandByName('scale');
            bc.commands.scale?.beginOnElement?.(el, el.position);
            actionBar.style.display = 'none';
          });

          mkBtn('✨ Sculpt', '#f472b6', async () => {
            if (!bc.commands.pull && typeof globalThis.CadModules !== 'undefined') {
              const PullCls = await globalThis.CadModules.loadToolSlice('pull');
              bc.registerCommand('pull', new PullCls(bc));
            }
            bc.setCommandByName('pull');
            actionBar.style.display = 'none';
          });

          mkBtn('✕', '#f87171', () => {
            if (el._cardEl) el._cardEl.remove();
            const inst = el.controllerRef;
            const lIdx = this._legoInstances.indexOf(inst);
            if (lIdx !== -1) this._legoInstances.splice(lIdx, 1);
            ElementOperations.deleteElement(el, bc.cadElements);
            showAssemblyBar(null);
          });

          const dismiss = document.createElement('button');
          dismiss.textContent = 'Hide';
          dismiss.style.cssText = 'padding:4px 6px; border:none; background:transparent; color:#94a3b8; font-family:monospace; font-size:10px; cursor:pointer;';
          dismiss.onclick = () => showAssemblyBar(null);
          actionBar.appendChild(dismiss);

          actionBar.style.display = 'flex';
        };
        this._showAssemblyBar = showAssemblyBar;

        bc.isExternalGizmoBusy = (event) => {
          if (bc.activeCommand) return false;
          for (const inst of this._legoInstances || []) {
            if (!inst?.gizmo || !inst._editorAttached) continue;
            if (inst.gizmo.dragState) return true;
            if (event && inst.gizmo.isPointerOverGizmo?.(event.clientX, event.clientY)) return true;
            if (event?.type === 'mousedown' && event.button === 0) {
              const hit = ElementOperations.handleHover(bc, { event });
              if (hit && hit.controllerRef === inst) return true;
            }
          }
          return false;
        };

        bc.onViewModeClick = (event) => {
          const picked = ElementOperations.handleHover(bc, { event });
          if (picked && picked.type === 'object3d') {
            showAssemblyBar(picked);
          } else {
            showAssemblyBar(null);
          }
        };

        bc.onViewModeEscape = () => {
          showAssemblyBar(null);
        };
      }
  _setCameraView(viewKey = 'iso') {
        if (!this.threeDView?.camera || !this.THREE) return;
        const THREE = this.THREE;
        const cam = this.threeDView.camera;
        const target = this.threeDView.target;

        const box = new THREE.Box3();
        for (const el of this.baseController?.cadElements || []) {
          if (el?.threejsObject && el.threejsObject.visible && !el.isTemporary) {
            el.threejsObject.updateMatrixWorld(true);
            box.expandByObject(el.threejsObject);
          }
        }

        const center = box.isEmpty() ? new THREE.Vector3(0, 0.7, 0) : box.getCenter(new THREE.Vector3());
        const size = box.isEmpty() ? new THREE.Vector3(2.4, 1.8, 2.4) : box.getSize(new THREE.Vector3());
        const span = Math.max(size.x, size.y, size.z, 1.5);
        const dist = Math.max(2.6, span * 2.1);

        if (viewKey === 'fit') {
          const dir = cam.position.clone().sub(target);
          if (dir.lengthSq() < 1e-6) dir.set(0.6, 0.45, 0.85);
          dir.normalize();
          target.copy(center);
          cam.position.copy(center).addScaledVector(dir, dist);
          cam.lookAt(target);
          return;
        }

        target.copy(center);
        if (viewKey === 'top') {
          cam.position.set(center.x, center.y + dist, center.z + 0.01);
        } else if (viewKey === 'front') {
          cam.position.set(center.x, center.y + span * 0.12, center.z + dist);
        } else if (viewKey === 'side') {
          cam.position.set(center.x + dist, center.y + span * 0.12, center.z);
        } else {
          cam.position.set(center.x + dist * 0.56, center.y + dist * 0.42, center.z + dist * 0.78);
        }
        cam.lookAt(target);
      }
}
if (typeof window !== 'undefined') window.Main = Main;
globalThis.Main = Main;
if (typeof module !== 'undefined' && module.exports) module.exports = Main;
