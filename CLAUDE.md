# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

这是一个基于Web的3D模型贴图编辑器，允许用户上传GLB 3D模型，在真实的UV展开图上绘制蒙版区域，然后将贴图精确应用到模型的指定区域。

### 核心功能
- **3D模型渲染**: 支持GLB格式的3D模型上传和实时渲染
- **UV展开编辑**: 显示模型的真实UV展开图，支持直接编辑
- **蒙版绘制**: 提供矩形、圆形、自由画笔等工具创建贴图区域
- **贴图应用**: 支持贴图的上传、定位、缩放、旋转，并限制在蒙版区域内
- **实时预览**: 3D视图实时显示贴图应用效果

### 技术架构

### 系统架构图
```mermaid
graph TB
    subgraph "Frontend (React)"
        A[React UI] --> B[Redux Store]
        A --> C[Three.js/Canvas]
        B --> D[Model State]
        B --> E[Mask State]
        B --> F[Texture State]
        C --> G[UV Editor]
        C --> H[3D Viewer]
    end
    
    subgraph "Backend (Express)"
        I[Express API] --> J[File Upload]
        I --> K[Image Processing]
        I --> L[GLB Parser]
        J --> M[Multer]
        K --> N[Sharp]
        L --> O[GLTF-Transform]
    end
    
    subgraph "Storage"
        P[Uploads/]
        P --> Q[models/]
        P --> R[textures/]
    end
    
    A -. HTTP/REST .-> I
    J --> P
    K --> P
    L --> P
    
    style A fill:#e1f5fe
    style I fill:#f3e5f5
    style P fill:#e8f5e8
```

### 核心数据流
```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant B as Backend
    participant S as Storage
    
    U->>F: 上传GLB文件
    F->>B: POST /api/upload/model
    B->>S: 保存文件
    B->>L: 解析GLB
    L->>B: 返回节点树/UV数据
    B->>F: 返回模型数据
    F->>U: 显示3D模型
    
    U->>F: 绘制蒙版
    F->>F: 更新Redux状态
    
    U->>F: 上传贴图
    F->>B: POST /api/upload/texture
    B->>S: 保存图片
    B->>K: 处理图片
    B->>F: 返回贴图URL
    
    U->>F: 调整贴图位置
    F->>F: UV坐标变换
    F->>U: 实时预览
    
    U->>F: 应用贴图
    F->>C: 更新3D材质
    C->>U: 显示最终效果
```

## 开发环境设置

### 前置要求
- Node.js 18+
- npm 或 yarn

### 启动开发环境
```bash
# 安装依赖
npm install

# 启动前端开发服务器（默认端口 5173）
npm run dev

# 启动后端开发服务器（默认端口 3001）
npm run dev:server

# 或同时启动前后端
npm run dev:all
```

### 构建和部署
```bash
# 构建生产版本
npm run build

# 预览生产构建
npm run preview

# 仅构建后端
npm run build:server
```

## 模块结构索引

### 📁 客户端模块 (`client/`)
**技术栈**: React 18 + TypeScript + Redux Toolkit + Three.js + Ant Design  
**详细文档**: [client/CLAUDE.md](./client/CLAUDE.md)

主要功能区域：
- **UV编辑器**: 真实UV展开图显示和编辑 ⭐核心
- **3D渲染**: Three.js驱动的3D模型展示
- **状态管理**: Redux Toolkit管理应用状态
- **UI组件**: Ant Design构建的用户界面

### 📁 服务端模块 (`server/`)
**技术栈**: Node.js + Express + Multer + Sharp + GLTF-Transform  
**详细文档**: [server/CLAUDE.md](./server/CLAUDE.md)

主要服务：
- **文件上传**: 处理GLB模型和贴图图片上传
- **图片处理**: Sharp驱动的图片优化和处理
- **模型解析**: GLB文件的解析和数据提取
- **API服务**: RESTful API接口

## 核心概念

### 1. UV坐标系
- U: 水平轴 (0-1, 从左到右)
- V: 垂直轴 (0-1, 从下到上)
- 贴图位置使用UV坐标精确定位

### 2. 蒙版系统
- 蒙版定义了贴图可以应用的区域
- 支持多种绘制工具：矩形、圆形、自由画笔
- 每个蒙版都有UV映射信息

### 3. 贴图变换
- 位置: 相对于蒙版中心的偏移
- 缩放: 相对于蒙版大小的比例
- 旋转: 绕贴图中心的角度

### 4. 状态管理
使用Redux Toolkit管理应用状态，主要状态切片：
- `modelSlice`: 3D模型数据、节点树、选中状态
- `maskSlice`: 蒙版区域、绘制工具、编辑状态
- `textureSlice`: 贴图文件、应用状态、变换参数
- `uiSlice`: UI布局、加载状态

## 工作流程

### 典型的贴图应用流程
1. **上传3D模型**: 通过文件上传组件上传GLB文件
2. **选择模型节点**: 在模型树中选择要编辑的网格节点
3. **绘制蒙版**: 切换到蒙版编辑模式，绘制贴图区域
4. **上传贴图**: 上传要应用的贴图图片
5. **调整贴图**: 在UV编辑器中调整贴图的位置、大小和角度
6. **应用贴图**: 点击应用按钮，将贴图应用到3D模型
7. **预览效果**: 在3D视图中查看最终效果

### 关键文件映射
- UV编辑器核心逻辑: `client/src/pages/LeftPanel/components/UVEditorSection/index.tsx`
- 3D渲染组件: `client/src/pages/RightPanel/components/Scene3DViewer/index.tsx`
- 模型状态管理: `client/src/store/slices/modelSlice.ts`
- 贴图API路由: `server/src/routes/upload.js`

## 性能考虑

### 前端优化
- 使用requestAnimationFrame节流Canvas绘制
- 组件懒加载和代码分割
- 图片压缩和格式优化
- 高DPI显示支持

### 后端优化
- 文件上传大小限制（10MB）
- 图片自动压缩和格式转换
- GLB文件流式处理
- 适当的缓存策略

## 调试和测试

### 常用调试命令
```bash
# 查看详细的Redux日志
console.log('State:', store.getState())

# 启用Three.js调试模式
window.__THREE_DEVTOOLS__ = true

# 查看网络请求
# 浏览器开发者工具 > Network 标签
```

### 测试策略
- 单元测试: 使用Jest测试工具函数
- 集成测试: 测试组件间的交互
- E2E测试: 测试完整的用户工作流

## 注意事项

### 文件处理
- 上传的文件保存在 `server/uploads/` 目录
- 支持的图片格式: JPG, PNG, WebP
- 支持的3D模型格式: GLB

### UV坐标系统
- 注意V坐标是翻转的（屏幕坐标系 vs UV坐标系）
- UV坐标转换时要考虑缩放和平移
- 边界检测使用UV空间坐标

### 状态同步
- 前后端通过API同步状态
- 使用WebSocket进行实时更新（TODO）
- 大文件操作需要显示进度条

## 扩展指南

### 添加新的贴图工具
1. 在 `UVEditorSection` 组件中添加工具按钮
2. 扩展 `maskTools` 配置数组
3. 实现对应的绘制逻辑
4. 更新Redux状态管理

### 支持新的3D格式
1. 在后端添加对应的解析器
2. 更新文件上传验证逻辑
3. 扩展3D渲染器的材质支持
4. 更新UI中的格式选项

## 常见问题

### 贴图显示异常
- 检查UV坐标是否正确
- 确认贴图URL可访问
- 验证蒙版区域是否有效

### 性能问题
- 大模型会导致卡顿，考虑简化几何体
- 多个贴图同时渲染会降低帧率
- Canvas绘制频繁时启用节流

### 文件上传失败
- 检查文件大小限制
- 验证文件格式支持
- 确认服务器磁盘空间