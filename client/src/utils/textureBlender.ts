import * as THREE from 'three';
import { SixViewRenderer, ViewCapture } from './sixViewRenderer';
import { ViewMask, ViewTexture } from '@store/slices/sixViewSlice';

export interface BlendedTextureResult {
  texture: THREE.Texture;
  canvas: HTMLCanvasElement;
  diffuseMap: THREE.Texture;
}

export class TextureBlender {
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.OrthographicCamera;
  private scene: THREE.Scene;
  private blendMaterial: THREE.ShaderMaterial;

  constructor() {
    // 创建用于纹理融合的渲染器
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      preserveDrawingBuffer: true,
      antialias: true
    });

    // 正交相机用于纹理渲染
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();

    // 创建纹理混合着色器
    this.blendMaterial = new THREE.ShaderMaterial({
      uniforms: {
        frontTexture: { value: null },
        backTexture: { value: null },
        leftTexture: { value: null },
        rightTexture: { value: null },
        topTexture: { value: null },
        bottomTexture: { value: null },
        frontMask: { value: null },
        backMask: { value: null },
        leftMask: { value: null },
        rightMask: { value: null },
        topMask: { value: null },
        bottomMask: { value: null },
        modelPosition: { value: new THREE.Vector3() },
        modelNormal: { value: new THREE.Vector3() },
        viewSeparationThreshold: { value: 0.8 }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vPosition;
        varying vec3 vNormal;

        void main() {
          vUv = uv;
          vPosition = position;
          vNormal = normal;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D frontTexture;
        uniform sampler2D backTexture;
        uniform sampler2D leftTexture;
        uniform sampler2D rightTexture;
        uniform sampler2D topTexture;
        uniform sampler2D bottomTexture;

        uniform sampler2D frontMask;
        uniform sampler2D backMask;
        uniform sampler2D leftMask;
        uniform sampler2D rightMask;
        uniform sampler2D topMask;
        uniform sampler2D bottomMask;
        uniform float viewSeparationThreshold;

        varying vec2 vUv;
        varying vec3 vPosition;
        varying vec3 vNormal;

        void main() {
          vec3 normal = normalize(vNormal);
          vec4 finalColor = vec4(1.0, 1.0, 1.0, 1.0); // 默认白色
          float totalWeight = 0.0;

          // 严格视图分离算法：使用可配置阈值确定唯一的主导视图
          // 只有当法线方向非常明确时才应用贴图
          float threshold = viewSeparationThreshold; // 使用可配置的阈值

          // 确定主导方向
          bool isFrontView = normal.z > threshold;
          bool isBackView = normal.z < -threshold;
          bool isLeftView = normal.x < -threshold;
          bool isRightView = normal.x > threshold;
          bool isTopView = normal.y > threshold;
          bool isBottomView = normal.y < -threshold;

          // 确保只有一个视图被激活
          if (isFrontView) {
            // 前视图投影
            vec2 projUV = vec2((vPosition.x + 1.0) * 0.5, (vPosition.y + 1.0) * 0.5);
            vec4 maskValue = texture2D(frontMask, projUV);
            if (maskValue.r > 0.1) {
              vec4 texColor = texture2D(frontTexture, projUV);
              finalColor.rgb = texColor.rgb;
              totalWeight = 1.0;
            }
          }
          else if (isBackView) {
            // 后视图投影
            vec2 projUV = vec2((-vPosition.x + 1.0) * 0.5, (vPosition.y + 1.0) * 0.5);
            vec4 maskValue = texture2D(backMask, projUV);
            if (maskValue.r > 0.1) {
              vec4 texColor = texture2D(backTexture, projUV);
              finalColor.rgb = texColor.rgb;
              totalWeight = 1.0;
            }
          }
          else if (isLeftView) {
            // 左视图投影
            vec2 projUV = vec2((-vPosition.z + 1.0) * 0.5, (vPosition.y + 1.0) * 0.5);
            vec4 maskValue = texture2D(leftMask, projUV);
            if (maskValue.r > 0.1) {
              vec4 texColor = texture2D(leftTexture, projUV);
              finalColor.rgb = texColor.rgb;
              totalWeight = 1.0;
            }
          }
          else if (isRightView) {
            // 右视图投影
            vec2 projUV = vec2((vPosition.z + 1.0) * 0.5, (vPosition.y + 1.0) * 0.5);
            vec4 maskValue = texture2D(rightMask, projUV);
            if (maskValue.r > 0.1) {
              vec4 texColor = texture2D(rightTexture, projUV);
              finalColor.rgb = texColor.rgb;
              totalWeight = 1.0;
            }
          }
          else if (isTopView) {
            // 顶视图投影
            vec2 projUV = vec2((vPosition.x + 1.0) * 0.5, (-vPosition.z + 1.0) * 0.5);
            vec4 maskValue = texture2D(topMask, projUV);
            if (maskValue.r > 0.1) {
              vec4 texColor = texture2D(topTexture, projUV);
              finalColor.rgb = texColor.rgb;
              totalWeight = 1.0;
            }
          }
          else if (isBottomView) {
            // 底视图投影
            vec2 projUV = vec2((vPosition.x + 1.0) * 0.5, (vPosition.z + 1.0) * 0.5);
            vec4 maskValue = texture2D(bottomMask, projUV);
            if (maskValue.r > 0.1) {
              vec4 texColor = texture2D(bottomTexture, projUV);
              finalColor.rgb = texColor.rgb;
              totalWeight = 1.0;
            }
          }
          // 如果不满足任何主导视图的条件，保持原始颜色（白色）

          // 归一化颜色
          if (totalWeight > 0.0) {
            finalColor.rgb /= totalWeight;
          }

          gl_FragColor = finalColor;
        }
      `,
      transparent: true
    });
  }

  /**
   * 创建蒙版纹理从六视图的蒙版数据
   */
  private createMaskTexture(
    masks: ViewMask[],
    size: number = 512
  ): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // 清空画布 (黑色背景，表示无蒙版)
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);

    // 绘制蒙版区域 (白色表示有蒙版)
    ctx.fillStyle = '#ffffff';
    masks.forEach(mask => {
      if (mask.type === 'rectangle' && mask.bounds) {
        ctx.fillRect(
          mask.bounds.minX * size,
          mask.bounds.minY * size,
          (mask.bounds.maxX - mask.bounds.minX) * size,
          (mask.bounds.maxY - mask.bounds.minY) * size
        );
      } else if (mask.type === 'freehand' || mask.type === 'circle') {
        ctx.beginPath();
        mask.points.forEach((point, index) => {
          if (index === 0) {
            ctx.moveTo(point.x * size, point.y * size);
          } else {
            ctx.lineTo(point.x * size, point.y * size);
          }
        });
        ctx.closePath();
        ctx.fill();
      }
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;
    return texture;
  }

  /**
   * 创建视图纹理从六视图的贴图数据
   */
  private async createViewTexture(
    capture: ViewCapture,
    masks: ViewMask[],
    textures: ViewTexture[],
    size: number = 512
  ): Promise<THREE.Texture> {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // 绘制基础视图
    const baseImage = new Image();
    await new Promise<void>((resolve) => {
      baseImage.onload = () => resolve();
      baseImage.src = capture.imageData;
    });
    ctx.drawImage(baseImage, 0, 0, size, size);

    // 绘制贴图到对应的蒙版区域
    for (const texture of textures) {
      const mask = masks.find(m => m.id === texture.maskId);
      if (!mask || !mask.bounds || !texture.imageUrl) continue;

      const textureImage = new Image();
      textureImage.crossOrigin = 'anonymous';

      await new Promise<void>((resolve) => {
        textureImage.onload = () => {
          ctx.save();

          // 设置蒙版裁剪区域
          ctx.beginPath();
          if (mask.type === 'rectangle' && mask.bounds) {
            ctx.rect(
              mask.bounds.minX * size,
              mask.bounds.minY * size,
              (mask.bounds.maxX - mask.bounds.minX) * size,
              (mask.bounds.maxY - mask.bounds.minY) * size
            );
          }
          ctx.clip();

          // 计算贴图位置
          const maskX = mask.bounds.minX * size;
          const maskY = mask.bounds.minY * size;
          const maskWidth = (mask.bounds.maxX - mask.bounds.minX) * size;
          const maskHeight = (mask.bounds.maxY - mask.bounds.minY) * size;

          const textureX = maskX + texture.x * maskWidth;
          const textureY = maskY + texture.y * maskHeight;
          const textureSize = Math.min(maskWidth, maskHeight) * texture.scale;

          // 应用变换并绘制贴图
          ctx.translate(textureX, textureY);
          ctx.rotate(texture.rotation * Math.PI / 180);
          ctx.drawImage(
            textureImage,
            -textureSize / 2,
            -textureSize / 2,
            textureSize,
            textureSize
          );

          ctx.restore();
          resolve();
        };
        textureImage.onerror = () => resolve(); // 忽略加载失败
        textureImage.src = texture.imageUrl;
      });
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;
    return texture;
  }

  /**
   * 融合六个方向的视图纹理到最终的3D贴图
   */
  async blendSixViewTextures(
    captures: ViewCapture[],
    viewMasks: {
      front: ViewMask[];
      back: ViewMask[];
      left: ViewMask[];
      right: ViewMask[];
      top: ViewMask[];
      bottom: ViewMask[];
    },
    viewTextures: {
      front: ViewTexture[];
      back: ViewTexture[];
      left: ViewTexture[];
      right: ViewTexture[];
      top: ViewTexture[];
      bottom: ViewTexture[];
    },
    outputSize: number = 1024,
    viewSeparationThreshold: number = 0.8
  ): Promise<BlendedTextureResult> {

    const viewNames: ('front' | 'back' | 'left' | 'right' | 'top' | 'bottom')[] =
      ['front', 'back', 'left', 'right', 'top', 'bottom'];

    // 为每个视图创建纹理和蒙版
    const texturePromises = viewNames.map(async (viewName) => {
      const capture = captures.find(c => c.view === viewName);
      if (!capture) return null;

      const masks = viewMasks[viewName] || [];
      const textures = viewTextures[viewName] || [];

      const viewTexture = await this.createViewTexture(capture, masks, textures, outputSize);
      const maskTexture = this.createMaskTexture(masks, outputSize);

      return {
        viewName,
        viewTexture,
        maskTexture
      };
    });

    const viewData = await Promise.all(texturePromises);

    // 更新着色器材质的纹理和阈值
    viewData.forEach(data => {
      if (!data) return;

      this.blendMaterial.uniforms[`${data.viewName}Texture`].value = data.viewTexture;
      this.blendMaterial.uniforms[`${data.viewName}Mask`].value = data.maskTexture;
    });

    // 设置视图分离阈值
    this.blendMaterial.uniforms.viewSeparationThreshold.value = viewSeparationThreshold;

    // 创建输出画布和纹理
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = outputSize;
    outputCanvas.height = outputSize;

    this.renderer.setSize(outputSize, outputSize);

    // 创建一个平面几何体用于渲染最终纹理
    const geometry = new THREE.PlaneGeometry(2, 2);
    const mesh = new THREE.Mesh(geometry, this.blendMaterial);
    this.scene.add(mesh);

    // 渲染融合纹理
    this.renderer.render(this.scene, this.camera);

    // 从WebGL画布复制到2D画布
    const ctx = outputCanvas.getContext('2d')!;
    ctx.drawImage(this.renderer.domElement, 0, 0);

    // 创建Three.js纹理
    const blendedTexture = new THREE.CanvasTexture(outputCanvas);
    blendedTexture.flipY = false;

    // 清理场景
    this.scene.remove(mesh);
    geometry.dispose();

    // 清理纹理资源
    viewData.forEach(data => {
      if (data) {
        data.viewTexture.dispose();
        data.maskTexture.dispose();
      }
    });

    return {
      texture: blendedTexture,
      canvas: outputCanvas,
      diffuseMap: blendedTexture
    };
  }

  /**
   * 应用融合后的纹理到3D模型
   */
  applyBlendedTextureToModel(
    model: THREE.Object3D,
    blendedTexture: THREE.Texture
  ): void {
    model.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach(material => {
            if (material instanceof THREE.MeshStandardMaterial ||
                material instanceof THREE.MeshLambertMaterial ||
                material instanceof THREE.MeshPhongMaterial) {
              material.map = blendedTexture;
              material.needsUpdate = true;
            }
          });
        } else if (child.material instanceof THREE.MeshStandardMaterial ||
                  child.material instanceof THREE.MeshLambertMaterial ||
                  child.material instanceof THREE.MeshPhongMaterial) {
          child.material.map = blendedTexture;
          child.material.needsUpdate = true;
        }
      }
    });
  }

  /**
   * 释放资源
   */
  dispose(): void {
    this.renderer.dispose();
    this.blendMaterial.dispose();
  }
}