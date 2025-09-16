import * as THREE from 'three';

export interface ViewCapture {
  view: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
  imageData: string;
  width: number;
  height: number;
  camera: {
    position: THREE.Vector3;
    rotation: THREE.Euler;
    fov?: number;
  };
}

export class SixViewRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private model: THREE.Object3D | null = null;
  private captureSize: number;

  constructor(captureSize: number = 512) {
    this.captureSize = captureSize;

    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      preserveDrawingBuffer: true,
      antialias: true
    });
    this.renderer.setSize(captureSize, captureSize);
    this.renderer.setClearColor(0xffffff, 0);

    this.scene = new THREE.Scene();

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 5, 5);
    this.scene.add(directionalLight);
  }

  setModel(model: THREE.Object3D) {
    if (this.model) {
      this.scene.remove(this.model);
    }
    this.model = model.clone();
    this.scene.add(this.model);

    const box = new THREE.Box3().setFromObject(this.model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    this.model.position.sub(center);

    const maxDim = Math.max(size.x, size.y, size.z);
    const scale = 2 / maxDim;
    this.model.scale.multiplyScalar(scale);
  }

  private createOrthographicCamera(distance: number): THREE.OrthographicCamera {
    const aspect = 1;
    const frustumSize = 2;
    const camera = new THREE.OrthographicCamera(
      frustumSize * aspect / -2,
      frustumSize * aspect / 2,
      frustumSize / 2,
      frustumSize / -2,
      0.1,
      distance * 2
    );
    return camera;
  }

  captureView(view: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'): ViewCapture | null {
    if (!this.model) return null;

    const distance = 5;
    const camera = this.createOrthographicCamera(distance);

    switch (view) {
      case 'front':
        camera.position.set(0, 0, distance);
        camera.lookAt(0, 0, 0);
        break;
      case 'back':
        camera.position.set(0, 0, -distance);
        camera.lookAt(0, 0, 0);
        break;
      case 'left':
        camera.position.set(-distance, 0, 0);
        camera.lookAt(0, 0, 0);
        break;
      case 'right':
        camera.position.set(distance, 0, 0);
        camera.lookAt(0, 0, 0);
        break;
      case 'top':
        camera.position.set(0, distance, 0);
        camera.lookAt(0, 0, 0);
        break;
      case 'bottom':
        camera.position.set(0, -distance, 0);
        camera.lookAt(0, 0, 0);
        break;
    }

    camera.updateMatrixWorld();

    this.renderer.render(this.scene, camera);
    const imageData = this.renderer.domElement.toDataURL('image/png');

    return {
      view,
      imageData,
      width: this.captureSize,
      height: this.captureSize,
      camera: {
        position: camera.position.clone(),
        rotation: camera.rotation.clone()
      }
    };
  }

  captureAllViews(): ViewCapture[] {
    const views: ('front' | 'back' | 'left' | 'right' | 'top' | 'bottom')[] =
      ['front', 'back', 'left', 'right', 'top', 'bottom'];

    const captures: ViewCapture[] = [];

    for (const view of views) {
      const capture = this.captureView(view);
      if (capture) {
        captures.push(capture);
      }
    }

    return captures;
  }

  projectPointToView(
    point3D: THREE.Vector3,
    view: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'
  ): { x: number; y: number } {
    const distance = 5;
    const camera = this.createOrthographicCamera(distance);

    switch (view) {
      case 'front':
        camera.position.set(0, 0, distance);
        break;
      case 'back':
        camera.position.set(0, 0, -distance);
        break;
      case 'left':
        camera.position.set(-distance, 0, 0);
        break;
      case 'right':
        camera.position.set(distance, 0, 0);
        break;
      case 'top':
        camera.position.set(0, distance, 0);
        break;
      case 'bottom':
        camera.position.set(0, -distance, 0);
        break;
    }

    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const projectedPoint = point3D.clone();
    projectedPoint.project(camera);

    return {
      x: (projectedPoint.x + 1) * this.captureSize / 2,
      y: (-projectedPoint.y + 1) * this.captureSize / 2
    };
  }

  viewToWorld(
    x: number,
    y: number,
    view: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'
  ): THREE.Vector3 {
    const ndcX = (x / this.captureSize) * 2 - 1;
    const ndcY = -(y / this.captureSize) * 2 + 1;

    const worldPoint = new THREE.Vector3();

    switch (view) {
      case 'front':
        worldPoint.set(ndcX, ndcY, 1);
        break;
      case 'back':
        worldPoint.set(-ndcX, ndcY, -1);
        break;
      case 'left':
        worldPoint.set(-1, ndcY, -ndcX);
        break;
      case 'right':
        worldPoint.set(1, ndcY, ndcX);
        break;
      case 'top':
        worldPoint.set(ndcX, 1, -ndcY);
        break;
      case 'bottom':
        worldPoint.set(ndcX, -1, ndcY);
        break;
    }

    return worldPoint;
  }

  dispose() {
    this.renderer.dispose();
    if (this.model) {
      this.scene.remove(this.model);
    }
  }
}