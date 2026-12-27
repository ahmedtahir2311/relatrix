import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { decideProposalSchema, type DecideProposalDto, type Proposal } from '@relatrix/contracts';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { toProposal } from './proposals.presenter';
import { ProposalsService } from './proposals.service';

@ApiTags('proposals')
@ApiBearerAuth('access-token')
@Controller()
export class ProposalsController {
  constructor(private readonly proposals: ProposalsService) {}

  @Get('schemas/:id/proposals')
  @ApiOperation({ summary: 'Changes that assistants proposed and that wait for an answer' })
  async pending(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) schemaId: string): Promise<Proposal[]> {
    return (await this.proposals.pending(schemaId, user.id)).map(toProposal);
  }

  @Post('proposals/:id/decision')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept or refuse. Accepting only marks it: the editor saves the design itself, so that it can be undone' })
  async decide(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(decideProposalSchema)) dto: DecideProposalDto): Promise<Proposal> {
    return toProposal(await this.proposals.decide(id, user.id, dto.accept));
  }
}
