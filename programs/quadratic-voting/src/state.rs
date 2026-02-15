use anchor_lang::prelude::*;



#[account]
#[derive(Debug, InitSpace)]
pub struct Dao {
    #[max_len(500)]
    pub name: String,
    pub authority: Pubkey,
    pub proposal_count: u64,
    pub bump: u8,
}


#[account]
#[derive(Debug, InitSpace)]
pub struct Proposal {
    pub author: Pubkey,
    #[max_len(500)]
    pub metadata: String,
    pub yes_votes: u64,
    pub no_votes: u64,
    pub bump: u8,
}


#[account]
#[derive(Debug, InitSpace)]
pub struct Vote {
    pub voter: Pubkey,
    pub vote_type: u8,
    pub vote_credits: u64,
    pub bump: u8,
}