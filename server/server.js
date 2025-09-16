import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs-extra';

// 导入路由
import uploadRoutes from './src/routes/upload.js';
import apiRoutes from './src/routes/api.js';
import filesRoutes from './src/routes/files.js';
import blenderRoutes from './src/routes/blender.js';

// 导入中间件
import errorHandler from './src/middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8081;

// 艹！确保上传目录存在
const uploadsDir = path.join(__dirname, 'uploads');
await fs.ensureDir(path.join(uploadsDir, 'glb'));
await fs.ensureDir(path.join(uploadsDir, 'textures'));
await fs.ensureDir(path.join(uploadsDir, 'temp'));

// 中间件配置
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// 静态文件服务
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// API路由
app.use('/api/upload', uploadRoutes);
app.use('/api', apiRoutes);
app.use('/api/files', filesRoutes);
app.use('/api/blender', blenderRoutes);

// 健康检查
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: '老王的3D贴图编辑器后端服务运行正常！',
    timestamp: new Date().toISOString()
  });
});

// 错误处理中间件
app.use(errorHandler);

// 404处理
app.use('*', (req, res) => {
  res.status(404).json({
    error: '接口不存在',
    message: `路径 ${req.originalUrl} 找不到，老王建议你检查一下API地址！`
  });
});

// 启动服务器
app.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════════════════════════════╗
  ║                 🎨 3D贴图编辑器后端服务                      ║
  ║                                                              ║
  ║  🚀 服务器启动成功！端口: ${PORT}                              ║
  ║  🌐 服务地址: http://localhost:${PORT}                        ║
  ║  📡 健康检查: http://localhost:${PORT}/health                 ║
  ║  📁 文件上传: /api/upload                                     ║
  ║                                                              ║
  ║  老王暴躁技术流 - 代码写得飞起！                                ║
  ╚══════════════════════════════════════════════════════════════╝
  `);
});

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('收到SIGTERM信号，正在优雅关闭服务器...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('收到SIGINT信号，正在关闭服务器...');
  process.exit(0);
});

export default app;