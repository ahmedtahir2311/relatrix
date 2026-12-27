import { All, Controller, OnApplicationShutdown, Req, Res, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler, type AuthInfo } from '@modelcontextprotocol/server';
import type { Response } from 'express';
import { Public } from '../../common/auth/public.decorator';
import type { AccessKeyRow } from '../../database/schema';
import { AccessKeyGuard, type KeyedRequest } from '../access-keys';
import { McpService } from './mcp.service';

/** Relatrix for coding assistants, over the Model Context Protocol. */
@ApiExcludeController()
@Controller('mcp')
export class McpController implements OnApplicationShutdown {
  // A fresh server for each request, so nothing of one key reaches another
  private readonly handler = createMcpHandler(({ authInfo }) => this.mcp.build(authInfo!.extra!.key as AccessKeyRow));
  private readonly serve = toNodeHandler(this.handler);

  constructor(private readonly mcp: McpService) {}

  // Every method: the protocol answers those it has no use for with a 405
  @All()
  @Public()
  @UseGuards(AccessKeyGuard)
  async handle(@Req() req: KeyedRequest, @Res() res: Response): Promise<void> {
    const auth: AuthInfo = { token: '', clientId: req.accessKey.id, scopes: [], extra: { key: req.accessKey } };
    await this.serve(Object.assign(req, { auth }), res, req.body);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.handler.close();
  }
}
