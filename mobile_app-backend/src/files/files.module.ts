import { BadRequestException, Controller, Module, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { diskStorage } from 'multer';

const dir = resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads');
mkdirSync(dir, { recursive: true });

/** Local file storage (stands in for GrünERP document management). */
@Controller('files')
class FilesController {
  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: dir,
        filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
      }),
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');
    return { url: `/uploads/${file.filename}`, name: file.originalname, mime: file.mimetype };
  }
}

@Module({ controllers: [FilesController] })
export class FilesModule {}
