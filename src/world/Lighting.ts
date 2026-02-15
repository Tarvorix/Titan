import * as THREE from 'three';

export class Lighting {
  private directionalLight: THREE.DirectionalLight;
  private hemisphereLight: THREE.HemisphereLight;

  constructor(scene: THREE.Scene) {
    // Directional sun light with shadows
    this.directionalLight = new THREE.DirectionalLight(0xFFF4E0, 2.0);
    this.directionalLight.position.set(200, 300, 100);
    this.directionalLight.castShadow = true;
    this.directionalLight.shadow.mapSize.width = 2048;
    this.directionalLight.shadow.mapSize.height = 2048;
    this.directionalLight.shadow.camera.near = 1;
    this.directionalLight.shadow.camera.far = 800;
    this.directionalLight.shadow.camera.left = -200;
    this.directionalLight.shadow.camera.right = 200;
    this.directionalLight.shadow.camera.top = 200;
    this.directionalLight.shadow.camera.bottom = -200;
    this.directionalLight.shadow.bias = -0.001;
    scene.add(this.directionalLight);

    // Hemisphere fill light
    this.hemisphereLight = new THREE.HemisphereLight(0xB1E1FF, 0xC8946E, 0.6);
    scene.add(this.hemisphereLight);
  }

  updateShadowCamera(targetPosition: THREE.Vector3): void {
    this.directionalLight.position.set(
      targetPosition.x + 200,
      300,
      targetPosition.z + 100
    );
    this.directionalLight.target.position.copy(targetPosition);
    this.directionalLight.target.updateMatrixWorld();
    this.directionalLight.shadow.camera.updateProjectionMatrix();
  }
}
