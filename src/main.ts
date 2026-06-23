import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

// Menginisialisasi peladen dan menerapkan perlindungan dasar pada titik masuk aplikasi
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Menerapkan validasi otomatis berbasis DTO pada seluruh rute secara global
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Praktik Keamanan: Membatasi izin akses hanya dari domain klien Next.js yang spesifik untuk mencegah eksploitasi lintas situs
  app.enableCors({
    origin: 'http://localhost:3000',
    methods: 'POST',
  });

  await app.listen(3001);
}
bootstrap();