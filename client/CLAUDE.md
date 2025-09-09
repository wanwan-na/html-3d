# CLAUDE.md

## 客户端模块 (client/)

> **位置**: `client/` | **技术栈**: React 18 + TypeScript + Redux Toolkit + Three.js  
> **入口文件**: `client/src/main.tsx` | **构建工具**: Vite

### 模块概述
客户端是基于React的3D贴图编辑器前端应用，负责用户界面交互、3D渲染和状态管理。

### 快速导航
- [🏠 返回根目录](../../CLAUDE.md)
- [📁 服务端模块](../server/CLAUDE.md)

---

## 核心架构

### 目录结构
```
client/src/
├── components/          # 通用UI组件
│   └── ErrorBoundary/   # 错误边界组件
├── pages/              # 页面级组件
│   ├── MainEditor/     # 主编辑器容器
│   ├── LeftPanel/      # 左侧工具面板
│   │   └── components/
│   │       ├── TopNavigationBar/     # 顶部导航栏
│   │       ├── FileUploadSection/    # 文件上传组件
│   │       ├── ModelTreeSection/     # 3D模型树
│   │       └── UVEditorSection/      # UV编辑器 ⭐核心
│   └── RightPanel/     # 右侧3D预览
│       └── components/
│           ├── Scene3DViewer/        # 3D场景渲染
│           ├── ViewportControls/     # 视角控制
│           └── StatusBar/           # 状态栏
├── store/              # Redux状态管理
│   ├── slices/         # 功能状态切片
│   └── index.ts        # Store配置
├── styles/             # 样式文件
├── utils/              # 工具函数
└── App.tsx             # 根组件
```

### 状态管理架构
```typescript
// 核心状态切片
├── modelSlice     // 3D模型数据、节点树、选中状态
├── maskSlice      // 蒙版区域、绘制工具、编辑状态  
├── textureSlice   // 贴图文件、应用状态、变换参数
├── uiSlice        // UI布局、加载状态、面板配置
└── index.ts       // Store配置和中间件
```

## 关键组件详解

### 1. UVEditorSection (UV编辑器)
**文件**: `pages/LeftPanel/components/UVEditorSection/index.tsx`  
**职责**: UV展开图显示、蒙版绘制、贴图编辑

#### 核心功能
- **UV坐标渲染**: 显示3D模型的真实UV展开图
- **蒙版绘制工具**: 
  - 矩形工具 (rectangle)
  - 圆形工具 (circle) 
  - 自由画笔 (freehand)
- **贴图操作**: 移动、缩放、旋转，带边界约束
- **双模式编辑**: 蒙版编辑模式 ↔ 贴图编辑模式
- **预览模式**: 纯查看模式，禁用编辑

#### 关键技术实现
```typescript
// UV坐标转换系统
const screenToUVCoordinates = (screenX, screenY) => {
  // 屏幕坐标 → UV坐标 (0-1)
  const u = (screenX - offsetX) / scaledSize;
  const v = 1 - (screenY - offsetY) / scaledSize; // V坐标翻转
  return { u, v };
};

// 贴图边界检测
const isTextureWithinMaskBounds = (textureX, textureY, width, height) => {
  // 确保贴图完全在蒙版区域内
  return textureLeft >= maskLeft && 
         textureRight <= maskRight &&
         textureTop >= maskTop && 
         textureBottom <= maskBottom;
};
```

### 2. Scene3DViewer (3D场景渲染)
**文件**: `pages/RightPanel/components/Scene3DViewer/index.tsx`  
**职责**: 3D模型渲染、贴图应用、相机控制

#### 渲染管线
```typescript
// 使用 @react-three/fiber
<Canvas>
  <ambientLight intensity={0.5} />
  <directionalLight position={[10, 10, 5]} />
  <GLBModel url={modelUrl} />
  <OrbitControls enablePan={true} />
  <gridHelper args={[10, 10]} />
  <axesHelper args={[5]} />
</Canvas>
```

### 3. 状态切片 (Slices)

#### modelSlice.ts
```typescript
// 管理的state
{
  nodes: Node[],        // 3D模型节点树
  meshes: Mesh[],      // 网格数据
  selectedNodeId: string,  // 当前选中的节点
  loading: boolean,    // 加载状态
  error: string | null // 错误信息
}
```

#### maskSlice.ts  
```typescript
// 管理的state
{
  regions: MaskRegion[],    // 蒙版区域列表
  activeRegionId: string,   // 当前激活的蒙版
  currentTool: 'rectangle' | 'circle' | 'freehand',
  isEditing: boolean       // 编辑状态
}
```

#### textureSlice.ts
```typescript
// 管理的state
{
  uploadedTextures: TextureFile[],  // 已上传的贴图
  activeTextureId: string,          // 当前选中的贴图
  appliedTextures: AppliedTexture[] // 已应用的贴图
}
```

## API接口

### 与后端通信
```typescript
// 文件上传
POST /api/upload/model    // 上传GLB模型
POST /api/upload/texture  // 上传贴图图片

// 文件管理
GET  /api/files/:filename // 获取文件
DELETE /api/files/:filename // 删除文件
```

### 示例请求
```typescript
// 上传贴图
const uploadTexture = async (file: File) => {
  const formData = new FormData();
  formData.append('texture', file);
  
  const response = await axios.post('/api/upload/texture', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  
  return response.data;
};
```

## 样式系统

### CSS架构
```
styles/
├── global.less     # 全局样式重置和变量
├── variables.less  # CSS变量定义（颜色、间距、字体）
└── components/     # 组件样式（使用CSS Modules）
```

### 设计令牌
```less
// variables.less
@primary-color: #1890ff;
@success-color: #52c41a;
@warning-color: #faad14;
@error-color: #ff4d4f;

// 间距系统
@spacing-unit: 8px;
@spacing-sm: @spacing-unit;
@spacing-md: @spacing-unit * 2;
@spacing-lg: @spacing-unit * 3;
```

## 开发指南

### 添加新的编辑工具
1. **在UVEditorSection中扩展**:
```typescript
// 添加工具按钮
const maskTools = [
  { key: 'newTool', label: '新工具', icon: <Icon /> }
];

// 实现绘制逻辑
const handleNewToolDrawing = (points) => {
  // 绘制逻辑
};
```

2. **更新Redux状态**:
```typescript
// maskSlice.ts
case 'newTool': {
  // 处理新工具的状态
}
```

### 性能优化技巧
- 使用 `useMemo` 缓存复杂的计算
- 使用 `useCallback` 避免函数重复创建
- Canvas绘制使用 `requestAnimationFrame` 节流
- 大列表使用虚拟滚动

### 调试方法
```typescript
// 启用Redux DevTools
const store = configureStore({
  reducer: rootReducer,
  devTools: process.env.NODE_ENV !== 'production'
});

// Three.js调试
window.THREE = THREE; // 暴露到全局
```

## 常见问题

### UV坐标相关问题
- **问题**: 贴图位置错位
- **解决**: 检查V坐标是否需要翻转
- **代码**: `const v = 1 - normalizedY;`

### 状态同步问题  
- **问题**: UI更新不及时
- **解决**: 确保正确使用Redux selectors
- **代码**: `const data = useSelector(selectData);`

### 内存泄漏
- **问题**: 组件卸载后事件监听器未清理
- **解决**: 在useEffect中返回清理函数
- **代码**: `return () => window.removeEventListener('resize', handler);`

## 测试策略

### 单元测试
```bash
# 运行测试
npm test

# 覆盖率
npm run test:coverage
```

### 测试示例
```typescript
// 测试UV坐标转换
describe('UV coordinate conversion', () => {
  it('should convert screen to UV correctly', () => {
    const result = screenToUVCoordinates(100, 100);
    expect(result.u).toBeCloseTo(0.5);
    expect(result.v).toBeCloseTo(0.5);
  });
});
```

## 构建和部署

### 环境变量
```env
# .env.development
VITE_API_URL=http://localhost:3001
VITE_UPLOAD_MAX_SIZE=10485760

# .env.production  
VITE_API_URL=https://api.example.com
```

### 构建优化
```typescript
// vite.config.ts
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          three: ['three', '@react-three/*']
        }
      }
    }
  }
});
```