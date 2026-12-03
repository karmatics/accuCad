class AccuCadSlices {
  static _loadPromises = new Map();

  static getSliceManifest() {
        if (typeof globalThis.CadModules !== 'undefined') {
          return globalThis.CadModules.getSliceManifest();
        }
        return {};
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
        if (typeof globalThis.CadModules !== 'undefined') {
          return await globalThis.CadModules.loadSlices(sliceNames);
        }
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
        if (typeof globalThis.CadModules !== 'undefined') {
          return await globalThis.CadModules.mountOnThreeJSLoader(threeApp, options);
        }
        throw new Error('[AccuCadSlices] Library/CadModules.js must be loaded.');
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