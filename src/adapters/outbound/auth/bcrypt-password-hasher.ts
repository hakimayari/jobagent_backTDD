import { Injectable } from '@nestjs/common';
import { compare } from 'bcryptjs';
import { PasswordHasherPort } from '../../../application/ports/password-hasher.port';

@Injectable()
export class BcryptPasswordHasher implements PasswordHasherPort {
  compare(plainText: string, passwordHash: string): Promise<boolean> {
    return compare(plainText, passwordHash);
  }
}
