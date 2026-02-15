import * as THREE from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';

export class Terrain {
  private mesh: THREE.Mesh;
  private heightData: Float32Array;
  private readonly mapSize: number;
  private readonly segments: number;
  private readonly maxHeight: number;
  private noise: ImprovedNoise;

  // Noise parameters for multi-octave Perlin terrain
  private readonly noiseScale = 0.004;
  private readonly octaves = 5;
  private readonly persistence = 0.5;
  private readonly lacunarity = 2.0;

  constructor(
    scene: THREE.Scene,
    mapSize: number,
    diffuseMap: THREE.Texture,
    normalMap: THREE.Texture,
    roughnessMap: THREE.Texture,
  ) {
    this.mapSize = mapSize;
    this.segments = 256;
    this.maxHeight = 35;
    this.noise = new ImprovedNoise();

    // Generate heightmap data
    const gridSize = this.segments + 1;
    this.heightData = new Float32Array(gridSize * gridSize);
    this.generateHeightmap();

    // Build subdivided plane geometry
    const geometry = new THREE.PlaneGeometry(
      this.mapSize, this.mapSize,
      this.segments, this.segments,
    );
    geometry.rotateX(-Math.PI / 2);

    // Displace vertices from heightmap
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const height = this.sampleHeightData(x, z);
      positions.setY(i, height);
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();

    // PBR material with burned ground textures
    const material = new THREE.MeshStandardMaterial({
      map: diffuseMap,
      normalMap: normalMap,
      normalScale: new THREE.Vector2(1, 1),
      roughnessMap: roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  private generateHeightmap(): void {
    const gridSize = this.segments + 1;
    const halfSize = this.mapSize / 2;
    const edgeFade = 50;
    const centerFlatRadius = 50;

    for (let iz = 0; iz < gridSize; iz++) {
      for (let ix = 0; ix < gridSize; ix++) {
        // Convert grid coords to world coords
        const x = (ix / this.segments) * this.mapSize - halfSize;
        const z = (iz / this.segments) * this.mapSize - halfSize;

        // Multi-octave Perlin noise
        let amplitude = 1.0;
        let frequency = this.noiseScale;
        let height = 0;
        let maxAmplitude = 0;

        for (let o = 0; o < this.octaves; o++) {
          height += this.noise.noise(x * frequency, 0, z * frequency) * amplitude;
          maxAmplitude += amplitude;
          amplitude *= this.persistence;
          frequency *= this.lacunarity;
        }

        // Normalize to [0, 1]
        height = ((height / maxAmplitude) + 1) * 0.5;

        // Edge fading: ramp height to 0 near map borders
        const distFromEdgeX = Math.min(x + halfSize, halfSize - x);
        const distFromEdgeZ = Math.min(z + halfSize, halfSize - z);
        const edgeFactor = Math.min(
          Math.min(distFromEdgeX, distFromEdgeZ) / edgeFade,
          1.0,
        );

        // Center flattening: quadratic ramp from flat center for ControlPoint
        const distFromCenter = Math.sqrt(x * x + z * z);
        const centerFlatten = distFromCenter < centerFlatRadius
          ? Math.pow(distFromCenter / centerFlatRadius, 2)
          : 1.0;

        const finalHeight = height * this.maxHeight * Math.max(0, edgeFactor) * centerFlatten;
        this.heightData[iz * gridSize + ix] = finalHeight;
      }
    }
  }

  /**
   * Sample height from the precomputed heightmap data at world coordinates.
   * Used during mesh construction.
   */
  private sampleHeightData(worldX: number, worldZ: number): number {
    const halfSize = this.mapSize / 2;
    const gridSize = this.segments + 1;

    // Convert world coords to grid coords [0, segments]
    const gx = ((worldX + halfSize) / this.mapSize) * this.segments;
    // After rotateX(-PI/2), vertex Z=-500 is row 0, Z=+500 is last row
    const gz = ((worldZ + halfSize) / this.mapSize) * this.segments;

    const ix = Math.round(Math.max(0, Math.min(this.segments, gx)));
    const iz = Math.round(Math.max(0, Math.min(this.segments, gz)));

    return this.heightData[iz * gridSize + ix];
  }

  /**
   * Get terrain height at any world (x, z) coordinate with bilinear interpolation.
   * This is the performance-critical function called many times per frame.
   */
  getHeightAt(x: number, z: number): number {
    const halfSize = this.mapSize / 2;
    const gridSize = this.segments + 1;

    // Clamp to map bounds
    x = Math.max(-halfSize, Math.min(halfSize, x));
    z = Math.max(-halfSize, Math.min(halfSize, z));

    // Convert world coords to grid coords [0, segments]
    const gx = ((x + halfSize) / this.mapSize) * this.segments;
    const gz = ((z + halfSize) / this.mapSize) * this.segments;

    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;

    // Clamp indices
    const ix0 = Math.min(ix, this.segments - 1);
    const iz0 = Math.min(iz, this.segments - 1);
    const ix1 = Math.min(ix0 + 1, this.segments);
    const iz1 = Math.min(iz0 + 1, this.segments);

    const h00 = this.heightData[iz0 * gridSize + ix0];
    const h10 = this.heightData[iz0 * gridSize + ix1];
    const h01 = this.heightData[iz1 * gridSize + ix0];
    const h11 = this.heightData[iz1 * gridSize + ix1];

    // Bilinear interpolation
    const h0 = h00 + (h10 - h00) * fx;
    const h1 = h01 + (h11 - h01) * fx;
    return h0 + (h1 - h0) * fz;
  }

  getMesh(): THREE.Mesh {
    return this.mesh;
  }
}
