# 3D贴图编辑器 UI设计规范

## 设计理念
- **极简主义**：界面简洁，功能明确，减少用户认知负担
- **专业工具感**：参考Blender、Maya等专业3D软件的UI设计
- **直观交互**：拖拽、点击、框选等自然交互方式
- **实时反馈**：所有操作都有即时的视觉反馈

## 色彩方案

### 主色调
- **背景色**：`#2b2b2b` (深灰色主题，保护用户眼睛)
- **面板背景**：`#3c3c3c` (稍浅的灰色)
- **边框颜色**：`#555555` (中性灰)
- **文字颜色**：`#ffffff` (白色主文字)
- **次要文字**：`#cccccc` (浅灰色)

### 功能色彩
- **主要按钮**：`#1890ff` (蓝色)
- **危险操作**：`#ff4d4f` (红色)
- **成功状态**：`#52c41a` (绿色)
- **警告提示**：`#faad14` (黄色)
- **蒙版高亮**：`#ff7875` (半透明红色)

### 蒙版区域颜色
```css
蒙版1: rgba(255, 120, 117, 0.6) /* 红色半透明 */
蒙版2: rgba(64, 169, 255, 0.6)  /* 蓝色半透明 */
蒙版3: rgba(135, 208, 104, 0.6) /* 绿色半透明 */
蒙版4: rgba(255, 197, 61, 0.6)  /* 黄色半透明 */
蒙版5: rgba(217, 128, 250, 0.6) /* 紫色半透明 */
```

## 字体规范
- **主标题**：16px, 字重600, 行高1.4
- **面板标题**：14px, 字重500, 行高1.3
- **正文**：12px, 字重400, 行高1.2
- **小字提示**：11px, 字重400, 行高1.1
- **代码/数值**：12px, 等宽字体 'Consolas'

## 布局规范

### 间距系统
- **超大间距**：24px (模块之间)
- **大间距**：16px (组件之间)
- **中等间距**：12px (元素之间)
- **小间距**：8px (紧密相关元素)
- **最小间距**：4px (内边距)

### 组件尺寸
- **按钮高度**：32px (主要按钮) / 28px (次要按钮)
- **输入框高度**：32px
- **滑块轨道高度**：4px
- **滑块把手尺寸**：16px × 16px
- **图标尺寸**：16px × 16px

## 具体UI组件设计

### 1. 文件上传组件
```css
.upload-area {
  border: 2px dashed #555555;
  border-radius: 8px;
  background: #3c3c3c;
  transition: all 0.3s ease;
}

.upload-area:hover {
  border-color: #1890ff;
  background: #404040;
}

.upload-area.dragover {
  border-color: #1890ff;
  background: #0050b3;
  opacity: 0.8;
}
```

**交互状态**：
- 默认：虚线边框，灰色背景
- 悬停：蓝色边框，背景稍亮
- 拖拽时：蓝色背景，边框高亮
- 上传中：进度条动画，禁用拖拽

### 2. 模型层级树组件
```css
.layer-tree {
  font-family: 'Consolas', monospace;
}

.tree-node {
  height: 28px;
  line-height: 28px;
  padding-left: 8px;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.tree-node:hover {
  background: #404040;
}

.tree-node.selected {
  background: #1890ff;
  color: #ffffff;
}

.tree-node.hidden {
  opacity: 0.5;
  text-decoration: line-through;
}
```

**图标系统**：
- 📁 文件夹（展开）
- 📂 文件夹（折叠）
- 🎭 网格对象
- 💡 灯光对象
- 📷 相机对象
- 🎨 材质球

### 3. 蒙版编辑工具栏
```css
.mask-toolbar {
  display: flex;
  gap: 8px;
  padding: 8px 12px;
  background: #404040;
  border-radius: 6px;
}

.mask-tool {
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #cccccc;
  cursor: pointer;
  transition: all 0.2s;
}

.mask-tool:hover {
  background: #555555;
  color: #ffffff;
}

.mask-tool.active {
  background: #1890ff;
  color: #ffffff;
}
```

**工具图标**：
- 🔲 矩形选择
- 🔴 圆形选择  
- ✏️ 自由画笔
- 🪣 魔术棒选择
- ✂️ 裁剪工具

### 4. 贴图缩略图网格
```css
.texture-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(80px, 1fr));
  gap: 8px;
  padding: 12px;
}

.texture-item {
  position: relative;
  aspect-ratio: 1;
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  border: 2px solid transparent;
  transition: all 0.2s;
}

.texture-item:hover {
  border-color: #ffffff;
  transform: scale(1.05);
}

.texture-item.selected {
  border-color: #1890ff;
  box-shadow: 0 0 12px rgba(24, 144, 255, 0.5);
}

.texture-preview {
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: #555555;
}

.texture-label {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  background: rgba(0, 0, 0, 0.8);
  color: #ffffff;
  font-size: 10px;
  padding: 2px 4px;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
```

### 5. 滑块控件设计
```css
.slider-container {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 8px 0;
}

.slider-label {
  min-width: 60px;
  font-size: 12px;
  color: #cccccc;
}

.slider-track {
  flex: 1;
  height: 4px;
  background: #555555;
  border-radius: 2px;
  position: relative;
  cursor: pointer;
}

.slider-fill {
  height: 100%;
  background: #1890ff;
  border-radius: 2px;
  transition: width 0.1s;
}

.slider-thumb {
  position: absolute;
  width: 16px;
  height: 16px;
  background: #ffffff;
  border: 2px solid #1890ff;
  border-radius: 50%;
  top: 50%;
  transform: translateY(-50%);
  cursor: grab;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
}

.slider-thumb:hover {
  transform: translateY(-50%) scale(1.1);
}

.slider-value {
  min-width: 50px;
  text-align: right;
  font-family: 'Consolas', monospace;
  font-size: 11px;
  color: #ffffff;
}
```

### 6. 3D视口控制器
```css
.viewport-controls {
  position: absolute;
  top: 12px;
  right: 12px;
  display: flex;
  gap: 8px;
  background: rgba(60, 60, 60, 0.9);
  padding: 8px;
  border-radius: 8px;
  backdrop-filter: blur(4px);
}

.viewport-button {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #cccccc;
  cursor: pointer;
  transition: all 0.2s;
}

.viewport-button:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

.viewport-button.active {
  background: #1890ff;
  color: #ffffff;
}
```

## 交互设计规范

### 1. 拖拽交互
- **拖拽提示**：鼠标悬停时显示虚线框
- **拖拽过程**：半透明效果，跟随鼠标移动
- **放置区域**：高亮显示可放置区域
- **放置完成**：300ms缓动动画

### 2. 选择交互
- **单选**：点击即选中，其他取消选择
- **多选**：Ctrl+点击累加选择
- **框选**：拖拽矩形框，框内元素全选
- **反选**：Ctrl+A 全选，Ctrl+Shift+A 反选

### 3. 右键菜单
```css
.context-menu {
  position: fixed;
  background: #3c3c3c;
  border: 1px solid #555555;
  border-radius: 8px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
  padding: 4px 0;
  min-width: 150px;
  z-index: 1000;
}

.context-menu-item {
  padding: 8px 16px;
  cursor: pointer;
  color: #ffffff;
  transition: background-color 0.2s;
}

.context-menu-item:hover {
  background: #404040;
}

.context-menu-divider {
  height: 1px;
  background: #555555;
  margin: 4px 8px;
}
```

### 4. 加载状态设计
```css
.loading-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(43, 43, 43, 0.8);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  z-index: 999;
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 4px solid #555555;
  border-left-color: #1890ff;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.loading-text {
  margin-top: 16px;
  color: #ffffff;
  font-size: 14px;
}

.loading-progress {
  width: 200px;
  height: 4px;
  background: #555555;
  border-radius: 2px;
  margin-top: 8px;
  overflow: hidden;
}

.loading-progress-bar {
  height: 100%;
  background: #1890ff;
  transition: width 0.3s;
}
```

### 5. 错误和提示消息
```css
.message-toast {
  position: fixed;
  top: 20px;
  right: 20px;
  max-width: 300px;
  padding: 12px 16px;
  border-radius: 8px;
  color: #ffffff;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
  animation: slideIn 0.3s ease-out;
  z-index: 2000;
}

.message-toast.success {
  background: #52c41a;
}

.message-toast.error {
  background: #ff4d4f;
}

.message-toast.warning {
  background: #faad14;
}

.message-toast.info {
  background: #1890ff;
}

@keyframes slideIn {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}
```

## 键盘快捷键设计
- **Ctrl+O**: 打开文件
- **Ctrl+S**: 保存项目
- **Ctrl+Z**: 撤销操作
- **Ctrl+Y**: 重做操作
- **Delete**: 删除选中元素
- **Ctrl+A**: 全选
- **Esc**: 取消当前操作
- **Space**: 播放/暂停预览
- **R**: 重置视角
- **G**: 显示/隐藏网格
- **1-5**: 快速选择蒙版工具

## 动画效果规范
- **入场动画**: 300ms ease-out
- **悬停效果**: 200ms ease
- **点击反馈**: 100ms ease-in-out
- **页面切换**: 400ms cubic-bezier(0.4, 0, 0.2, 1)
- **加载动画**: 1s linear infinite

---

**设计原则**：
1. 保持一致性 - 相同功能使用相同的交互方式
2. 提供反馈 - 所有操作都要有即时反馈
3. 容错性 - 提供撤销功能，防止误操作
4. 可访问性 - 支持键盘操作，良好的对比度
5. 性能优先 - 优化动画性能，避免卡顿