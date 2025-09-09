import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs-extra';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 艹！老王我的文件存储配置
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      let uploadPath;
      
      if (file.fieldname === 'glb') {
        uploadPath = path.join(__dirname, '../../uploads/glb');
      } else if (file.fieldname === 'texture') {
        uploadPath = path.join(__dirname, '../../uploads/textures');
      } else {
        uploadPath = path.join(__dirname, '../../uploads/temp');
      }
      
      // 确保目录存在
      await fs.ensureDir(uploadPath);
      cb(null, uploadPath);
    } catch (error) {
      console.error('艹！创建上传目录失败:', error);
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    // 生成唯一文件名，避免文件名冲突这种SB问题
    const fileExt = path.extname(file.originalname);
    const fileName = `${uuidv4()}${fileExt}`;
    cb(null, fileName);
  }
});

// 文件过滤器
const fileFilter = (req, file, cb) => {
  if (file.fieldname === 'glb') {
    // GLB文件检查
    if (file.mimetype === 'model/gltf-binary' || 
        file.originalname.toLowerCase().endsWith('.glb')) {
      cb(null, true);
    } else {
      const error = new Error('只支持GLB格式的3D模型文件！');
      error.code = 'INVALID_FILE_TYPE';
      cb(error, false);
    }
  } else if (file.fieldname === 'texture') {
    // 贴图文件检查
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      const error = new Error('只支持JPG、PNG、WEBP格式的图片文件！');
      error.code = 'INVALID_FILE_TYPE';
      cb(error, false);
    }
  } else {
    const error = new Error('未知的文件字段！');
    error.code = 'INVALID_FILE_TYPE';
    cb(error, false);
  }
};

// Multer配置
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB限制，老王我觉得够用了
    files: 10 // 最多10个文件
  },
  fileFilter: fileFilter
});

// 导出不同的上传中间件
export const uploadGLB = upload.single('glb');
export const uploadTexture = upload.single('texture');
export const uploadMultiple = upload.array('files', 10);

// 文件大小格式化工具
export const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

// 检查文件是否存在
export const checkFileExists = async (filePath) => {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
};

// 删除文件
export const deleteFile = async (filePath) => {
  try {
    if (await checkFileExists(filePath)) {
      await fs.unlink(filePath);
      console.log(`文件删除成功: ${filePath}`);
      return true;
    }
    return false;
  } catch (error) {
    console.error('艹！删除文件失败:', error);
    return false;
  }
};

export default upload;