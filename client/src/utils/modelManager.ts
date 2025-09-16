import * as THREE from 'three';

class ModelManager {
  private static instance: ModelManager;
  private currentScene: THREE.Object3D | null = null;
  private listeners: ((scene: THREE.Object3D) => void)[] = [];

  private constructor() {}

  static getInstance(): ModelManager {
    if (!ModelManager.instance) {
      ModelManager.instance = new ModelManager();
    }
    return ModelManager.instance;
  }

  setCurrentScene(scene: THREE.Object3D) {
    this.currentScene = scene;
    console.log('ModelManager: Scene updated', scene);

    // 通知所有监听器
    this.listeners.forEach(listener => {
      listener(scene);
    });
  }

  getCurrentScene(): THREE.Object3D | null {
    return this.currentScene;
  }

  onSceneUpdate(callback: (scene: THREE.Object3D) => void) {
    this.listeners.push(callback);

    // 如果已有场景，立即调用回调
    if (this.currentScene) {
      callback(this.currentScene);
    }

    // 返回取消订阅函数
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  clear() {
    this.currentScene = null;
    this.listeners = [];
  }
}

export default ModelManager.getInstance();