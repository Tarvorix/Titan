import * as THREE from 'three';
import { Squad } from '@/units/Squad';

/**
 * Manages unit selection state. Handles raycaster-based click selection
 * and visual selection ring indicators.
 */
export class SelectionManager {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private selectedIds: Set<number> = new Set();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  // Visual selection rings per selected squad
  private selectionRings: Map<number, THREE.Mesh> = new Map();
  private ringGeometry: THREE.RingGeometry;
  private ringMaterial: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.camera = camera;

    // Shared geometry and material for selection rings
    this.ringGeometry = new THREE.RingGeometry(5, 6.5, 32);
    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: 0x44FF44,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }

  /**
   * Handle a click at screen coordinates. Raycasts against player squad meshes.
   * Returns the ID of the clicked squad, or -1 if nothing was hit.
   */
  handleClick(
    screenX: number,
    screenY: number,
    playerSquads: Squad[],
    shiftHeld: boolean,
  ): number {
    // Convert screen coords to normalized device coords
    this.pointer.x = (screenX / window.innerWidth) * 2 - 1;
    this.pointer.y = -(screenY / window.innerHeight) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Collect meshes from alive player squads
    const meshToSquad = new Map<THREE.Mesh, Squad>();
    const meshes: THREE.Object3D[] = [];
    for (const squad of playerSquads) {
      if (!squad.isAlive()) continue;
      const mesh = squad.getMesh();
      meshToSquad.set(mesh, squad);
      meshes.push(mesh);
    }

    const intersects = this.raycaster.intersectObjects(meshes, false);

    if (intersects.length > 0) {
      const hitMesh = intersects[0].object as THREE.Mesh;
      const hitSquad = meshToSquad.get(hitMesh);

      if (hitSquad) {
        const squadId = hitSquad.getId();

        if (shiftHeld) {
          // Toggle selection
          if (this.selectedIds.has(squadId)) {
            this.deselectSquad(squadId);
          } else {
            this.selectSquad(squadId, hitSquad);
          }
        } else {
          // Single select (clear others first)
          this.deselectAll();
          this.selectSquad(squadId, hitSquad);
        }

        return squadId;
      }
    }

    // Clicked empty space — deselect all (unless shift held)
    if (!shiftHeld) {
      this.deselectAll();
    }

    return -1;
  }

  /**
   * Select a specific squad by ID. Creates visual ring indicator.
   */
  selectSquad(squadId: number, squad: Squad): void {
    if (this.selectedIds.has(squadId)) return;

    this.selectedIds.add(squadId);

    // Create selection ring
    const ring = new THREE.Mesh(this.ringGeometry, this.ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(squad.getPosition());
    ring.position.y += 0.3;
    this.scene.add(ring);
    this.selectionRings.set(squadId, ring);
  }

  /**
   * Deselect a specific squad. Removes visual indicator.
   */
  private deselectSquad(squadId: number): void {
    this.selectedIds.delete(squadId);

    const ring = this.selectionRings.get(squadId);
    if (ring) {
      this.scene.remove(ring);
      this.selectionRings.delete(squadId);
    }
  }

  /**
   * Deselect all squads and remove all visual indicators.
   */
  deselectAll(): void {
    for (const [id, ring] of this.selectionRings) {
      this.scene.remove(ring);
    }
    this.selectionRings.clear();
    this.selectedIds.clear();
  }

  /**
   * Update selection ring positions to follow selected squads.
   * Call this each frame.
   */
  update(playerSquads: Squad[]): void {
    // Build lookup of alive squads by ID
    const squadMap = new Map<number, Squad>();
    for (const squad of playerSquads) {
      if (squad.isAlive()) {
        squadMap.set(squad.getId(), squad);
      }
    }

    // Update ring positions, remove rings for dead squads
    const toRemove: number[] = [];
    for (const [id, ring] of this.selectionRings) {
      const squad = squadMap.get(id);
      if (!squad) {
        // Squad is dead — remove selection
        toRemove.push(id);
      } else {
        ring.position.copy(squad.getPosition());
        ring.position.y += 0.3;
      }
    }

    for (const id of toRemove) {
      this.deselectSquad(id);
    }
  }

  /**
   * Get the set of selected squad IDs.
   */
  getSelectedIds(): Set<number> {
    return this.selectedIds;
  }

  /**
   * Get selected squads from a list of all player squads.
   */
  getSelectedSquads(playerSquads: Squad[]): Squad[] {
    if (this.selectedIds.size === 0) return [];
    return playerSquads.filter(s => this.selectedIds.has(s.getId()) && s.isAlive());
  }

  /**
   * Check if any squads are selected.
   */
  hasSelection(): boolean {
    return this.selectedIds.size > 0;
  }

  /**
   * Get the count of selected squads.
   */
  getSelectionCount(): number {
    return this.selectedIds.size;
  }

  dispose(): void {
    this.deselectAll();
    this.ringGeometry.dispose();
    this.ringMaterial.dispose();
  }
}
