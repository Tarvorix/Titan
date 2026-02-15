import * as THREE from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import {
  LEFT_LANE_X,
  RIGHT_LANE_X,
  LANE_HALF_WIDTH,
  LANE_NEXUS_WIDEN_RADIUS,
  PLAYER_BASE_Z,
  ENEMY_BASE_Z,
  BASE_HALF_WIDTH,
  BASE_HALF_DEPTH,
  NEXUS_Z,
  NEXUS_RADIUS,
} from '@/types/index';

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

  // Barrier wall height for areas outside valid lanes/bases
  private readonly barrierHeight = 60;

  // Margin beyond lane edge before barrier starts (smooth transition zone)
  private readonly barrierMargin = 15;

  constructor(
    scene: THREE.Scene,
    mapSize: number,
    diffuseMap: THREE.Texture,
    normalMap: THREE.Texture,
    roughnessMap: THREE.Texture,
  ) {
    this.mapSize = mapSize;
    this.segments = 512;
    this.maxHeight = 20;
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

  /**
   * Smoothstep interpolation: returns 0 when t <= 0, 1 when t >= 1,
   * and smooth Hermite interpolation in between.
   */
  private smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  /**
   * Compute lane mask at world (x, z). Returns 0.0 inside lanes (flat),
   * 1.0 outside lanes (allow terrain height). Smooth transition at edges.
   */
  private getLaneMask(x: number, z: number): number {
    const laneHalfWidth = LANE_HALF_WIDTH;
    const transitionWidth = 20; // smooth transition zone width

    // Check if near a nexus point — lanes widen there
    const leftNexusDist = Math.sqrt((x - LEFT_LANE_X) ** 2 + (z - NEXUS_Z) ** 2);
    const rightNexusDist = Math.sqrt((x - RIGHT_LANE_X) ** 2 + (z - NEXUS_Z) ** 2);
    const nearNexus = Math.min(leftNexusDist, rightNexusDist);
    const nexusWidenFactor = nearNexus < LANE_NEXUS_WIDEN_RADIUS
      ? 1.0 + 0.5 * (1.0 - nearNexus / LANE_NEXUS_WIDEN_RADIUS)
      : 1.0;

    const effectiveHalfWidth = laneHalfWidth * nexusWidenFactor;

    // Distance to nearest lane centerline
    const distToLeftLane = Math.abs(x - LEFT_LANE_X);
    const distToRightLane = Math.abs(x - RIGHT_LANE_X);
    const distToNearestLane = Math.min(distToLeftLane, distToRightLane);

    // 0 inside lane, smooth transition to 1 outside
    return this.smoothstep(effectiveHalfWidth, effectiveHalfWidth + transitionWidth, distToNearestLane);
  }

  /**
   * Compute rectangular base mask at world (x, z). Returns 0.0 inside base areas (flat),
   * 1.0 outside. Both player and enemy bases use rectangular areas that span both lanes.
   */
  private getBaseMask(x: number, z: number): number {
    const transitionWidth = 20;

    // Rectangular distance: max of normalized distances on each axis
    // Player base
    const playerDx = Math.max(0, Math.abs(x) - BASE_HALF_WIDTH);
    const playerDz = Math.max(0, Math.abs(z - PLAYER_BASE_Z) - BASE_HALF_DEPTH);
    const playerRectDist = Math.sqrt(playerDx * playerDx + playerDz * playerDz);

    // Enemy base
    const enemyDx = Math.max(0, Math.abs(x) - BASE_HALF_WIDTH);
    const enemyDz = Math.max(0, Math.abs(z - ENEMY_BASE_Z) - BASE_HALF_DEPTH);
    const enemyRectDist = Math.sqrt(enemyDx * enemyDx + enemyDz * enemyDz);

    const nearestBaseDist = Math.min(playerRectDist, enemyRectDist);

    return this.smoothstep(0, transitionWidth, nearestBaseDist);
  }

  /**
   * Compute nexus mask at world (x, z). Returns 0.0 inside nexus areas (flat),
   * 1.0 outside. Both lane nexus points.
   */
  private getNexusMask(x: number, z: number): number {
    const transitionWidth = 15;

    const leftNexusDist = Math.sqrt((x - LEFT_LANE_X) ** 2 + (z - NEXUS_Z) ** 2);
    const rightNexusDist = Math.sqrt((x - RIGHT_LANE_X) ** 2 + (z - NEXUS_Z) ** 2);
    const nearestNexusDist = Math.min(leftNexusDist, rightNexusDist);

    return this.smoothstep(NEXUS_RADIUS, NEXUS_RADIUS + transitionWidth, nearestNexusDist);
  }

  /**
   * Compute central ridge height bonus between the two lanes.
   * Massive barrier (60m+) separating the lanes — impassable wall.
   */
  private getCentralRidgeBonus(x: number, z: number): number {
    // Only add ridge in the mid-zone between lanes
    const innerEdgeLeft = LEFT_LANE_X + LANE_HALF_WIDTH + 20;  // -90
    const innerEdgeRight = RIGHT_LANE_X - LANE_HALF_WIDTH - 20; // +90

    if (x < innerEdgeLeft || x > innerEdgeRight) return 0;

    // Parabolic ridge shape — peak at center (x=0)
    const ridgeCenter = (innerEdgeLeft + innerEdgeRight) / 2;
    const ridgeHalfSpan = (innerEdgeRight - innerEdgeLeft) / 2;
    const normalizedDist = Math.abs(x - ridgeCenter) / ridgeHalfSpan;
    const ridgeProfile = 1.0 - normalizedDist * normalizedDist;

    // Taper ridge near bases (no ridge in base areas)
    const baseProximity = Math.min(
      Math.abs(z - PLAYER_BASE_Z),
      Math.abs(z - ENEMY_BASE_Z),
    );
    const ridgeTaper = this.smoothstep(BASE_HALF_DEPTH, BASE_HALF_DEPTH + 60, baseProximity);

    return ridgeProfile * ridgeTaper * 20; // max 20m extra height — visible hill, not a wall
  }

  /**
   * Compute barrier height for areas outside valid lanes and bases.
   * Returns 0 inside valid areas, ramps up to barrierHeight outside.
   */
  private getBarrierHeight(x: number, z: number): number {
    // Check if inside any valid area (lane corridor or base rectangle)
    // Distance to nearest lane corridor (x distance only)
    const distToLeftLane = Math.abs(x - LEFT_LANE_X);
    const distToRightLane = Math.abs(x - RIGHT_LANE_X);
    const distToNearestLaneCorridor = Math.min(distToLeftLane, distToRightLane);

    // Inside a lane corridor?
    const laneEffectiveWidth = LANE_HALF_WIDTH + this.barrierMargin;
    const inLaneCorridor = distToNearestLaneCorridor <= laneEffectiveWidth;

    // Inside player base rectangle?
    const inPlayerBase = Math.abs(x) <= BASE_HALF_WIDTH + this.barrierMargin
      && Math.abs(z - PLAYER_BASE_Z) <= BASE_HALF_DEPTH + this.barrierMargin;

    // Inside enemy base rectangle?
    const inEnemyBase = Math.abs(x) <= BASE_HALF_WIDTH + this.barrierMargin
      && Math.abs(z - ENEMY_BASE_Z) <= BASE_HALF_DEPTH + this.barrierMargin;

    if (inLaneCorridor || inPlayerBase || inEnemyBase) {
      return 0;
    }

    // Outside all valid areas — compute distance to nearest valid edge
    // Distance to nearest lane edge
    const laneEdgeDist = distToNearestLaneCorridor - laneEffectiveWidth;

    // Distance to nearest base edge (rectangular distance)
    const playerBaseDx = Math.max(0, Math.abs(x) - (BASE_HALF_WIDTH + this.barrierMargin));
    const playerBaseDz = Math.max(0, Math.abs(z - PLAYER_BASE_Z) - (BASE_HALF_DEPTH + this.barrierMargin));
    const playerBaseEdgeDist = Math.sqrt(playerBaseDx * playerBaseDx + playerBaseDz * playerBaseDz);

    const enemyBaseDx = Math.max(0, Math.abs(x) - (BASE_HALF_WIDTH + this.barrierMargin));
    const enemyBaseDz = Math.max(0, Math.abs(z - ENEMY_BASE_Z) - (BASE_HALF_DEPTH + this.barrierMargin));
    const enemyBaseEdgeDist = Math.sqrt(enemyBaseDx * enemyBaseDx + enemyBaseDz * enemyBaseDz);

    const distToNearestValid = Math.min(laneEdgeDist, playerBaseEdgeDist, enemyBaseEdgeDist);

    // Ramp up barrier height quickly outside valid area
    const rampWidth = 20; // 20m transition from flat to full wall
    const rampFactor = this.smoothstep(0, rampWidth, distToNearestValid);

    return rampFactor * this.barrierHeight;
  }

  /**
   * Check if a world position is inside a valid area (lane corridor or base rectangle).
   * Used by TitanController for movement clamping.
   */
  isValidArea(x: number, z: number): boolean {
    // Inside a lane corridor? (x distance to nearest lane center <= half width)
    const distToLeftLane = Math.abs(x - LEFT_LANE_X);
    const distToRightLane = Math.abs(x - RIGHT_LANE_X);
    const distToNearestLane = Math.min(distToLeftLane, distToRightLane);
    if (distToNearestLane <= LANE_HALF_WIDTH) {
      return true;
    }

    // Inside player base rectangle?
    if (Math.abs(x) <= BASE_HALF_WIDTH && Math.abs(z - PLAYER_BASE_Z) <= BASE_HALF_DEPTH) {
      return true;
    }

    // Inside enemy base rectangle?
    if (Math.abs(x) <= BASE_HALF_WIDTH && Math.abs(z - ENEMY_BASE_Z) <= BASE_HALF_DEPTH) {
      return true;
    }

    return false;
  }

  /**
   * Compute lane-edge berm bonus. Adds subtle raised ridges at lane edges,
   * giving lanes a "trench through terrain" feel.
   */
  private getLaneDetailBonus(x: number, _z: number): number {
    const distToLeftLane = Math.abs(x - LEFT_LANE_X);
    const distToRightLane = Math.abs(x - RIGHT_LANE_X);
    const distToNearestLane = Math.min(distToLeftLane, distToRightLane);

    // Berm at lane edges (3m high, 5m wide transition)
    if (distToNearestLane > LANE_HALF_WIDTH - 5 && distToNearestLane < LANE_HALF_WIDTH + 5) {
      const bermProfile = 1.0 - Math.abs(distToNearestLane - LANE_HALF_WIDTH) / 5;
      return bermProfile * 3;
    }

    return 0;
  }

  private generateHeightmap(): void {
    const gridSize = this.segments + 1;
    const halfSize = this.mapSize / 2;
    const edgeFade = 50;

    for (let iz = 0; iz < gridSize; iz++) {
      for (let ix = 0; ix < gridSize; ix++) {
        // Convert grid coords to world coords
        const x = (ix / this.segments) * this.mapSize - halfSize;
        const z = (iz / this.segments) * this.mapSize - halfSize;

        // Multi-octave Perlin noise for natural terrain detail
        let amplitude = 1.0;
        let frequency = this.noiseScale;
        let noiseHeight = 0;
        let maxAmplitude = 0;

        for (let o = 0; o < this.octaves; o++) {
          noiseHeight += this.noise.noise(x * frequency, 0, z * frequency) * amplitude;
          maxAmplitude += amplitude;
          amplitude *= this.persistence;
          frequency *= this.lacunarity;
        }

        // Normalize to [0, 1]
        noiseHeight = ((noiseHeight / maxAmplitude) + 1) * 0.5;

        // Edge fading: ramp height to 0 near map borders
        const distFromEdgeX = Math.min(x + halfSize, halfSize - x);
        const distFromEdgeZ = Math.min(z + halfSize, halfSize - z);
        const edgeFactor = Math.min(
          Math.min(distFromEdgeX, distFromEdgeZ) / edgeFade,
          1.0,
        );

        // MOBA layout masks — these flatten specific areas
        const laneMask = this.getLaneMask(x, z);
        const baseMask = this.getBaseMask(x, z);
        const nexusMask = this.getNexusMask(x, z);

        // Combined mask: take the minimum (most flattening wins)
        const combinedMask = Math.min(laneMask, baseMask, nexusMask);

        // Base terrain height: noise * maxHeight * edgeFade * MOBA masks
        const baseHeight = noiseHeight * this.maxHeight * Math.max(0, edgeFactor) * combinedMask;

        // Add central ridge bonus (elevated terrain hill between lanes)
        const ridgeBonus = this.getCentralRidgeBonus(x, z) * Math.max(0, edgeFactor);

        // Add lane-edge berms for visual variety
        const laneDetail = this.getLaneDetailBonus(x, z) * Math.max(0, edgeFactor);

        // Add barrier walls outside valid areas (lanes + bases)
        const barrier = this.getBarrierHeight(x, z) * Math.max(0, edgeFactor);

        const finalHeight = baseHeight + ridgeBonus + laneDetail + barrier;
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
