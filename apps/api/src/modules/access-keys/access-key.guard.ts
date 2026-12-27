import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AccessKeyRow } from '../../database/schema';
import { AccessKeysService } from './access-keys.service';

export type KeyedRequest = Request & { accessKey: AccessKeyRow };

/** For @Public() routes that programs call. A session's token does not open them, and a key opens nothing else. */
@Injectable()
export class AccessKeyGuard implements CanActivate {
  constructor(private readonly keys: AccessKeysService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<KeyedRequest>();
    // From the header only: an address ends up in logs
    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
    const key = token && (await this.keys.verify(token));
    if (!key) {
      http.getResponse<Response>().setHeader('WWW-Authenticate', 'Bearer');
      throw new UnauthorizedException('This access key does not work. Make one in Relatrix, under Integrations.');
    }
    request.accessKey = key;
    return true;
  }
}
