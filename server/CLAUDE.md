# CLAUDE.md

## 服务端模块 (server/)

> **位置**: `server/` | **技术栈**: Node.js + Express + Multer + Sharp  
> **入口文件**: `server/src/index.js` | **运行环境**: Node.js 18+

### 模块概述
服务端提供RESTful API服务，处理文件上传、图片处理、GLB模型解析等功能，为前端提供数据支持。

### 快速导航
- [🏠 返回根目录](../../CLAUDE.md)
- [📁 客户端模块](../client/CLAUDE.md)

---

## 核心架构

### 目录结构
```
server/src/
├── middleware/         # 中间件
│   ├── errorHandler.js # 全局错误处理
│   ├── upload.js       # 文件上传配置
│   └── cors.js         # 跨域处理
├── routes/             # API路由定义
│   ├── api.js          # 主路由入口
│   ├── upload.js       # 文件上传路由
│   └── files.js        # 文件管理路由
├── services/           # 业务逻辑层
│   ├── imageProcessor.js # 图片处理服务
│   ├── glbParser.js      # GLB模型解析服务
│   └── fileService.js    # 文件管理服务
├── utils/              # 工具函数
│   ├── fileUtils.js    # 文件操作工具
│   └── validation.js   # 数据验证
├── config/             # 配置文件
│   └── upload.config.js # 上传配置
└── index.js            # 应用入口
```

### API端点总览
```
GET  /api/health        # 健康检查
POST /api/upload/model  # 上传GLB模型
POST /api/upload/texture # 上传贴图图片
GET  /api/files/:filename # 获取文件
DELETE /api/files/:filename # 删除文件
GET  /api/models/:id/texture # 获取模型贴图
```

## 核心服务详解

### 1. 文件上传服务 (upload.js)
**文件**: `routes/upload.js` | **依赖**: Multer + Sharp

#### 功能特性
- **文件类型验证**: 支持GLB、JPG、PNG、WebP
- **大小限制**: 默认10MB（可配置）
- **图片处理**: 自动压缩、格式转换、尺寸调整
- **安全检查**: 文件类型嗅探、恶意文件检测

#### 核心代码
```javascript
// Multer配置
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// 文件类型验证
const fileFilter = (req, file, cb) => {
  const allowedTypes = {
    'model': ['model/gltf-binary', 'application/octet-stream'],
    'texture': ['image/jpeg', 'image/png', 'image/webp']
  };
  
  if (req.path.includes('model')) {
    return allowedTypes.model.includes(file.mimetype) 
      ? cb(null, true) 
      : cb(new Error('Invalid model file type'), false);
  }
  
  if (req.path.includes('texture')) {
    return allowedTypes.texture.includes(file.mimetype) 
      ? cb(null, true) 
      : cb(new Error('Invalid texture file type'), false);
  }
};
```

### 2. 图片处理服务 (imageProcessor.js)
**文件**: `services/imageProcessor.js` | **依赖**: Sharp

#### 处理流程
```javascript
// 图片处理管道
const processImage = async (inputPath, outputPath) => {
  await sharp(inputPath)
    .resize(2048, 2048, { // 限制最大尺寸
      fit: 'inside',
      withoutEnlargement: true
    })
    .jpeg({ quality: 85 }) // 转换为JPEG，85%质量
    .toFile(outputPath);
};

// 生成缩略图
const generateThumbnail = async (inputPath, size = 200) => {
  return await sharp(inputPath)
    .resize(size, size)
    .jpeg({ quality: 80 })
    .toBuffer();
};
```

### 3. GLB解析服务 (glbParser.js)
**文件**: `services/glbParser.js` | **依赖**: @gltf-transform/core

#### 解析功能
```javascript
// 解析GLB文件结构
const parseGLB = async (filePath) => {
  const document = await read(filePath);
  const root = document.getRoot();
  
  // 提取节点树
  const nodes = [];
  const meshes = [];
  
  root.listNodes().forEach(node => {
    nodes.push({
      id: node.getName(),
      name: node.getName(),
      mesh: node.getMesh() ? node.getMesh().getName() : null,
      // ...其他属性
    });
  });
  
  // 提取网格数据
  root.listMeshes().forEach(mesh => {
    const primitives = mesh.listPrimitives();
    meshes.push({
      id: mesh.getName(),
      name: mesh.getName(),
      primitives: primitives.map(prim => ({
        vertexCount: prim.getAttribute('POSITION')?.getCount() || 0,
        uvCoordinates: extractUVCoordinates(prim),
        indices: prim.getIndices()?.getArray() || []
      }))
    });
  });
  
  return { nodes, meshes };
};

// 提取UV坐标
const extractUVCoordinates = (primitive) => {
  const uvAttr = primitive.getAttribute('TEXCOORD_0');
  if (!uvAttr) return [];
  
  const array = uvAttr.getArray();
  const uvCoords = [];
  
  for (let i = 0; i < array.length; i += 2) {
    uvCoords.push({
      u: array[i],
      v: array[i + 1]
    });
  }
  
  return uvCoords;
};
```

## 中间件系统

### 1. 错误处理中间件 (errorHandler.js)
```javascript
const errorHandler = (err, req, res, next) => {
  // 记录错误日志
  logger.error(err.stack);
  
  // 文件上传错误
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'File too large',
      max_size: config.upload.maxSize
    });
  }
  
  // 文件类型错误
  if (err.message.includes('Invalid file type')) {
    return res.status(415).json({
      error: err.message
    });
  }
  
  // 默认错误
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
};
```

### 2. CORS中间件 (cors.js)
```javascript
const corsHandler = (req, res, next) => {
  res.header('Access-Control-Allow-Origin', config.cors.origin);
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
  } else {
    next();
  }
};
```

## 配置管理

### 环境变量配置
```javascript
// config/index.js
module.exports = {
  port: process.env.PORT || 3001,
  upload: {
    maxSize: process.env.UPLOAD_MAX_SIZE || 10 * 1024 * 1024, // 10MB
    allowedTypes: {
      model: ['glb'],
      texture: ['jpg', 'jpeg', 'png', 'webp']
    },
    path: process.env.UPLOAD_PATH || './uploads'
  },
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173'
  }
};
```

## 性能优化

### 1. 文件上传优化
- **流式处理**: 使用流式上传减少内存占用
- **并发限制**: 限制同时上传的文件数量
- **进度追踪**: 提供上传进度反馈

```javascript
// 流式上传示例
const uploadStream = (req, res) => {
  const stream = fs.createWriteStream(filePath);
  req.pipe(stream);
  
  stream.on('finish', () => {
    res.json({ success: true });
  });
};
```

### 2. 缓存策略
- **静态文件缓存**: 设置适当的Cache-Control头
- **处理结果缓存**: 缓存图片处理结果
- **CDN集成**: 支持静态资源CDN

```javascript
// 缓存中间件
const cache = (duration) => {
  return (req, res, next) => {
    res.set('Cache-Control', `public, max-age=${duration}`);
    next();
  };
};
```

## 安全考虑

### 1. 文件上传安全
- **文件类型验证**: 不仅检查扩展名，还检查文件签名
- **文件大小限制**: 防止DoS攻击
- **路径遍历防护**: 防止访问系统文件
- **病毒扫描**: 集成病毒扫描服务（可选）

```javascript
// 文件签名验证
const verifyFileSignature = (filePath, expectedType) => {
  const signature = fs.readFileSync(filePath, { encoding: 'hex' }).substring(0, 8);
  const signatures = {
    'glb': '676c5446', // glTF magic number
    'jpg': 'ffd8ffe0',
    'png': '89504e47'
  };
  
  return signatures[expectedType] === signature.toLowerCase();
};
```

### 2. API安全
- **速率限制**: 使用express-rate-limit
- **输入验证**: 使用joi验证输入数据
- **HTTPS强制**: 生产环境强制使用HTTPS

## 监控和日志

### 1. 日志系统
```javascript
// winston日志配置
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});
```

### 2. 健康检查
```javascript
// 健康检查端点
app.get('/api/health', (req, res) => {
  const health = {
    uptime: process.uptime(),
    timestamp: Date.now(),
    status: 'OK',
    checks: {
      memory: process.memoryUsage(),
      disk: checkDiskSpace()
    }
  };
  
  res.json(health);
});
```

## 部署指南

### 1. 生产环境配置
```bash
# 环境变量
NODE_ENV=production
PORT=3001
UPLOAD_PATH=/var/www/uploads
CORS_ORIGIN=https://yourdomain.com

# 启动服务
pm2 start ecosystem.config.js
```

### 2. PM2配置
```javascript
// ecosystem.config.js
module.exports = {
  apps: [{
    name: '3d-texture-editor-server',
    script: 'src/index.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3001
    }
  }]
};
```

## 常见问题

### 1. 文件上传失败
- **检查磁盘空间**: 确保有足够的存储空间
- **检查权限**: 确保上传目录有写入权限
- **检查文件大小**: 确保文件未超过大小限制

### 2. GLB解析错误
- **验证文件格式**: 确保是有效的GLB文件
- **检查依赖版本**: 确保@gltf-transform/core版本兼容
- **查看错误日志**: 检查具体的解析错误信息

### 3. 性能问题
- **监控内存使用**: 大文件处理可能导致内存泄漏
- **优化图片处理**: 调整Sharp处理参数
- **使用集群模式**: 利用多核CPU

## 测试

### 单元测试
```bash
# 运行测试
npm test

# 测试覆盖率
npm run test:coverage
```

### API测试示例
```javascript
// 测试文件上传
describe('POST /api/upload/texture', () => {
  it('should upload texture file', async () => {
    const response = await request(app)
      .post('/api/upload/texture')
      .attach('texture', 'test/fixtures/test.jpg')
      .expect(200);
    
    expect(response.body).toHaveProperty('file');
    expect(response.body).toHaveProperty('imageInfo');
  });
});
```