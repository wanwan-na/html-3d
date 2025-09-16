# 3D模型贴图编辑器

一个基于Node.js全栈开发的3D模型贴图编辑工具，支持GLB文件上传、模型层级展示、蒙版区域选择和实时贴图预览功能。

## 功能特性

- 🎯 **GLB模型上传**：支持拖拽上传GLB格式3D模型文件
- 🌲 **模型层级树**：展示3D模型的层级结构，支持组件选择
- 🎭 **蒙版编辑**：矩形、圆形、自由画笔等多种蒙版创建工具
- 🖼️ **贴图管理**：支持多种图片格式，实时预览和属性调整
- 🎮 **3D实时预览**：基于Three.js的高性能3D渲染引擎
- ⚡ **实时更新**：所有操作实时反馈到3D视图中

## 技术架构

### 后端技术栈
- Node.js 18+ + Express.js
- Multer (文件上传)
- Sharp (图片处理)
- @gltf-transform/core (GLB解析)

### 前端技术栈  
- React 18 + TypeScript
- Three.js + @react-three/fiber
- Ant Design (UI组件库)
- Redux Toolkit (状态管理)
- Vite (构建工具)

## 项目结构

```
3d-texture-editor/
├── server/          # Node.js后端服务
├── client/          # React前端应用  
├── shared/          # 共享代码和类型定义
└── docs/           # 项目文档
```

## 快速开始

### 环境要求
- Node.js >= 18.0.0
- npm >= 9.0.0

### 安装依赖

```bash
# 安装后端依赖
cd server
npm install

# 安装前端依赖
cd ../client
npm install
```

### 启动开发服务

```bash
# 启动后端服务 (端口: 3001)
cd server
npm run dev

# 启动前端服务 (端口: 5173)
cd client  
npm run dev
```

访问 http://localhost:5173 即可使用应用

## 开发指南

### 后端API接口
- `POST /api/upload/glb` - 上传GLB文件
- `POST /api/upload/texture` - 上传贴图文件
- `GET /api/models/:id` - 获取模型信息
- `GET /api/files` - 获取文件列表

### 前端组件
- `FileUploader` - 文件上传组件
- `LayerTree` - 模型层级树
- `MaskEditor` - 蒙版编辑器
- `TextureManager` - 贴图管理器
- `Scene3D` - 3D场景渲染

## 部署*

### 生产环境构建
```bash
# 构建前端
cd client
npm run build

# 启动生产服务器
cd ../server
npm start
```

## 贡献

欢迎提交 Issue 和 Pull Request！

## 许可证

MIT License

---

**开发者**: 老王暴躁技术流
**版本**: 1.0.0-MVP****
**更新**: 2024-01-XX