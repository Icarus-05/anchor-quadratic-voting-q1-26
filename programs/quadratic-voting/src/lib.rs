use anchor_lang::prelude::*;

mod instructions;
mod state;

use instructions::*;

declare_id!("3GD5kcsrjogg6o5Znj2Gy61nnyWXvJr52tvER4D4XKeR");

#[program]
pub mod quadratic_voting {
    use super::*;

    pub fn init_dao(ctx: Context<InitDao>, name: String) -> Result<()> {
        instructions::init_dao(ctx, name)
    }

    pub fn init_proposal(ctx: Context<InitProposal>, metadata: String) -> Result<()> {
        instructions::init_proposal(ctx, metadata)
    }

    pub fn cast_vote(ctx: Context<CastVote>, vote_type: u8) -> Result<()> {
        instructions::cast_vote(ctx, vote_type)
    }
}
