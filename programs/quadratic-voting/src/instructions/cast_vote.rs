use anchor_lang::prelude::*;
use anchor_spl::token_interface::{TokenAccount, TokenInterface};

use crate::state::{Dao, Proposal, Vote};


#[derive(Accounts)]
pub struct CastVote<'info> {
    #[account(mut)]
    pub voter: Signer<'info>,

    pub dao: Account<'info, Dao>,
    
    #[account(mut)]
    pub proposal: Account<'info, Proposal>,

    #[account(
        init,
        payer = voter,
        space = 8+ Vote::INIT_SPACE,
        seeds = [b"vote", voter.key().as_ref(), proposal.key().as_ref()],
        bump
    )]
    pub vote: Account<'info, Vote>,

    #[account(
        token::authority = voter,
    )]
    pub creator_token_account: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn cast_vote(ctx: Context<CastVote>, vote_type: u8) -> Result<()> {

    let vote = &mut ctx.accounts.vote;
    let proposal = &mut ctx.accounts.proposal;

    let voting_credits = (ctx.accounts.creator_token_account.amount as f64).sqrt() as u64;

    // Update proposal vote counts based on vote type
    if vote_type == 1 {
        proposal.yes_votes += voting_credits;
    } else {
        proposal.no_votes += voting_credits;
    }

    vote.set_inner(
        Vote {
            voter: ctx.accounts.voter.key(),
            vote_type,
            vote_credits: voting_credits,
            bump: ctx.bumps.vote,
        }
    );

    Ok(())
}