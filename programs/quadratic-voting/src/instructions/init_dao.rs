use anchor_lang::prelude::*;



use crate::state::Dao;

#[derive(Accounts)]
#[instruction(name: String)]
pub struct InitDao<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,

    #[account(
        init,
        payer = creator,
        space = Dao::INIT_SPACE,
        seeds = [b"dao", creator.key().as_ref(), name.as_bytes()],
        bump
    )]
    pub dao: Account<'info, Dao>,

    pub system_program: Program<'info, System>,
}

pub fn init_dao(ctx: Context<InitDao>, name: String) -> Result<()> {

    let dao = &mut ctx.accounts.dao;
    dao.set_inner(
        Dao {
            name,
            authority: ctx.accounts.creator.key(),
            proposal_count: 0,
            bump: ctx.bumps.dao,
        }
    );

    Ok(())
}