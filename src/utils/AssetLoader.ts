import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

export interface LoadedAssets {
  titanGLTF: GLTF;
  enemyTitanGLTF: GLTF;
  diffuseMap: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export class AssetLoader {
  private loadingManager: THREE.LoadingManager;
  private gltfLoader: GLTFLoader;
  private textureLoader: THREE.TextureLoader;
  private exrLoader: EXRLoader;
  private onProgress: (progress: number, status: string) => void;

  constructor(onProgress: (progress: number, status: string) => void) {
    this.onProgress = onProgress;

    this.loadingManager = new THREE.LoadingManager();
    this.loadingManager.onProgress = (_url, loaded, total) => {
      const progress = (loaded / total) * 100;
      this.onProgress(progress, `Loading assets... ${loaded}/${total}`);
    };

    this.gltfLoader = new GLTFLoader(this.loadingManager);
    this.textureLoader = new THREE.TextureLoader(this.loadingManager);
    this.exrLoader = new EXRLoader(this.loadingManager);
  }

  async loadAll(): Promise<LoadedAssets> {
    this.onProgress(0, 'LOADING TITAN MODEL...');

    const [titanGLTF, enemyTitanGLTF, diffuseMap, normalMap, roughnessMap] = await Promise.all([
      this.loadGLTF('/models/warlord_titan.glb'),
      this.loadGLTF('/models/psi_warlord.glb'),
      this.loadTexture('/textures/terrain_red_01_diff_4k.jpg'),
      this.loadEXR('/textures/terrain_red_01_nor_gl_4k.exr'),
      this.loadTexture('/textures/terrain_red_01_rough_4k.jpg'),
    ]);

    this.configureGroundTexture(diffuseMap, true);
    this.configureGroundTexture(normalMap, false);
    this.configureGroundTexture(roughnessMap, false);

    this.onProgress(100, 'READY');

    return { titanGLTF, enemyTitanGLTF, diffuseMap, normalMap, roughnessMap };
  }

  private loadGLTF(url: string): Promise<GLTF> {
    return new Promise((resolve, reject) => {
      this.gltfLoader.load(url, resolve, undefined, reject);
    });
  }

  private loadTexture(url: string): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      this.textureLoader.load(url, resolve, undefined, reject);
    });
  }

  private loadEXR(url: string): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      this.exrLoader.load(url, (texture) => {
        resolve(texture);
      }, undefined, reject);
    });
  }

  private configureGroundTexture(texture: THREE.Texture, isSRGB: boolean): void {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(20, 20);
    if (isSRGB) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }
  }
}
