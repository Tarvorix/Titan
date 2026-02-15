import * as THREE from 'three';

export class Skybox {
  constructor(scene: THREE.Scene) {
    scene.background = new THREE.Color(0x87CEEB);
    scene.fog = new THREE.FogExp2(0xC8B67E, 0.0008);
  }
}
