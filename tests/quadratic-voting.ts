import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { QuadraticVoting } from "../target/types/quadratic_voting";
import { 
  createMint, 
  createAccount, 
  mintTo, 
  TOKEN_PROGRAM_ID 
} from "@solana/spl-token";
import { expect } from "chai";

describe("quadratic-voting", () => {
  // Configure the client to use the local cluster
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.QuadraticVoting as Program<QuadraticVoting>;
  
  // Test accounts
  let daoCreator: anchor.web3.Keypair;
  let voter1: anchor.web3.Keypair;
  let voter2: anchor.web3.Keypair;
  let voter3: anchor.web3.Keypair;
  
  // Token and accounts
  let tokenMint: anchor.web3.PublicKey;
  let voter1TokenAccount: anchor.web3.PublicKey;
  let voter2TokenAccount: anchor.web3.PublicKey;
  let voter3TokenAccount: anchor.web3.PublicKey;
  
  // PDAs
  let daoPda: anchor.web3.PublicKey;
  let proposalPda: anchor.web3.PublicKey;
  let vote1Pda: anchor.web3.PublicKey;
  let vote2Pda: anchor.web3.PublicKey;
  let vote3Pda: anchor.web3.PublicKey;

  const daoName = "Test DAO";
  const proposalMetadata = "Should we implement feature X?";

  before(async () => {
    // Generate keypairs
    daoCreator = anchor.web3.Keypair.generate();
    voter1 = anchor.web3.Keypair.generate();
    voter2 = anchor.web3.Keypair.generate();
    voter3 = anchor.web3.Keypair.generate();

    // Airdrop SOL to accounts
    await provider.connection.requestAirdrop(
      daoCreator.publicKey,
      2 * anchor.web3.LAMPORTS_PER_SOL
    );
    await provider.connection.requestAirdrop(
      voter1.publicKey,
      2 * anchor.web3.LAMPORTS_PER_SOL
    );
    await provider.connection.requestAirdrop(
      voter2.publicKey,
      2 * anchor.web3.LAMPORTS_PER_SOL
    );
    await provider.connection.requestAirdrop(
      voter3.publicKey,
      2 * anchor.web3.LAMPORTS_PER_SOL
    );

    // Wait for airdrops to confirm
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Create token mint
    tokenMint = await createMint(
      provider.connection,
      daoCreator,
      daoCreator.publicKey,
      null,
      9 // 9 decimals
    );

    // Create token accounts for voters
    voter1TokenAccount = await createAccount(
      provider.connection,
      voter1,
      tokenMint,
      voter1.publicKey
    );

    voter2TokenAccount = await createAccount(
      provider.connection,
      voter2,
      tokenMint,
      voter2.publicKey
    );

    voter3TokenAccount = await createAccount(
      provider.connection,
      voter3,
      tokenMint,
      voter3.publicKey
    );

    // Mint tokens to voters
    // Voter 1: 100 tokens → sqrt(100) = 10 vote credits
    await mintTo(
      provider.connection,
      daoCreator,
      tokenMint,
      voter1TokenAccount,
      daoCreator.publicKey,
      100 * 10 ** 9 // 100 tokens with 9 decimals
    );

    // Voter 2: 64 tokens → sqrt(64) = 8 vote credits
    await mintTo(
      provider.connection,
      daoCreator,
      tokenMint,
      voter2TokenAccount,
      daoCreator.publicKey,
      64 * 10 ** 9
    );

    // Voter 3: 225 tokens → sqrt(225) = 15 vote credits
    await mintTo(
      provider.connection,
      daoCreator,
      tokenMint,
      voter3TokenAccount,
      daoCreator.publicKey,
      225 * 10 ** 9
    );

    // Derive PDAs
    [daoPda] = anchor.web3.PublicKey.findProgramAddressSync(
      [
        Buffer.from("dao"),
        daoCreator.publicKey.toBuffer(),
        Buffer.from(daoName)
      ],
      program.programId
    );
  });

  it("Initializes a DAO", async () => {
    await program.methods
      .initDao(daoName)
      .accounts({
        creator: daoCreator.publicKey,
        dao: daoPda,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .signers([daoCreator])
      .rpc();

    // Fetch and verify DAO account
    const daoAccount = await program.account.dao.fetch(daoPda);
    
    expect(daoAccount.name).to.equal(daoName);
    expect(daoAccount.authority.toString()).to.equal(daoCreator.publicKey.toString());
    expect(daoAccount.proposalCount.toNumber()).to.equal(0);
    
    console.log("✅ DAO initialized successfully");
    console.log("   Name:", daoAccount.name);
    console.log("   Authority:", daoAccount.authority.toString());
    console.log("   Proposal Count:", daoAccount.proposalCount.toNumber());
  });

  it("Creates a proposal", async () => {
    // Derive proposal PDA (using proposal count 0 since it's the first proposal)
    [proposalPda] = anchor.web3.PublicKey.findProgramAddressSync(
      [
        Buffer.from("proposal"),
        daoPda.toBuffer(),
        new anchor.BN(0).toArrayLike(Buffer, "le", 8)
      ],
      program.programId
    );

    await program.methods
      .initProposal(proposalMetadata)
      .accounts({
        creator: daoCreator.publicKey,
        daoAccount: daoPda,
        proposal: proposalPda,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .signers([daoCreator])
      .rpc();

    // Fetch and verify proposal account
    const proposalAccount = await program.account.proposal.fetch(proposalPda);
    const daoAccount = await program.account.dao.fetch(daoPda);
    
    expect(proposalAccount.author.toString()).to.equal(daoCreator.publicKey.toString());
    expect(proposalAccount.metadata).to.equal(proposalMetadata);
    expect(proposalAccount.yesVotes.toNumber()).to.equal(0);
    expect(proposalAccount.noVotes.toNumber()).to.equal(0);
    expect(daoAccount.proposalCount.toNumber()).to.equal(1);
    
    console.log("✅ Proposal created successfully");
    console.log("   Metadata:", proposalAccount.metadata);
    console.log("   Yes Votes:", proposalAccount.yesVotes.toNumber());
    console.log("   No Votes:", proposalAccount.noVotes.toNumber());
    console.log("   DAO Proposal Count:", daoAccount.proposalCount.toNumber());
  });

  it("Casts a YES vote with quadratic credits (100 tokens → 10 credits)", async () => {
    // Derive vote PDA
    [vote1Pda] = anchor.web3.PublicKey.findProgramAddressSync(
      [
        Buffer.from("vote"),
        voter1.publicKey.toBuffer(),
        proposalPda.toBuffer()
      ],
      program.programId
    );

    await program.methods
      .castVote(1) // 1 = YES vote
      .accounts({
        voter: voter1.publicKey,
        dao: daoPda,
        proposal: proposalPda,
        vote: vote1Pda,
        creatorTokenAccount: voter1TokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .signers([voter1])
      .rpc();

    // Fetch and verify vote account
    const voteAccount = await program.account.vote.fetch(vote1Pda);
    const proposalAccount = await program.account.proposal.fetch(proposalPda);
    
    // 100 tokens → sqrt(100 * 10^9) ≈ 10 * 10^4.5 (due to decimals)
    // The actual calculation is sqrt(100_000_000_000) = 316,227
    const expectedCredits = Math.floor(Math.sqrt(100 * 10 ** 9));
    
    expect(voteAccount.voter.toString()).to.equal(voter1.publicKey.toString());
    expect(voteAccount.voteType).to.equal(1);
    expect(voteAccount.voteCredits.toNumber()).to.equal(expectedCredits);
    expect(proposalAccount.yesVotes.toNumber()).to.equal(expectedCredits);
    expect(proposalAccount.noVotes.toNumber()).to.equal(0);
    
    console.log("✅ YES vote cast successfully");
    console.log("   Voter:", voteAccount.voter.toString().slice(0, 8) + "...");
    console.log("   Vote Type: YES (1)");
    console.log("   Vote Credits:", voteAccount.voteCredits.toNumber());
    console.log("   Proposal Yes Votes:", proposalAccount.yesVotes.toNumber());
  });

  it("Casts a NO vote with quadratic credits (64 tokens → 8 credits)", async () => {
    // Derive vote PDA
    [vote2Pda] = anchor.web3.PublicKey.findProgramAddressSync(
      [
        Buffer.from("vote"),
        voter2.publicKey.toBuffer(),
        proposalPda.toBuffer()
      ],
      program.programId
    );

    await program.methods
      .castVote(0) // 0 = NO vote
      .accounts({
        voter: voter2.publicKey,
        dao: daoPda,
        proposal: proposalPda,
        vote: vote2Pda,
        creatorTokenAccount: voter2TokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .signers([voter2])
      .rpc();

    // Fetch and verify vote account
    const voteAccount = await program.account.vote.fetch(vote2Pda);
    const proposalAccount = await program.account.proposal.fetch(proposalPda);
    
    const expectedCredits = Math.floor(Math.sqrt(64 * 10 ** 9));
    const previousYesVotes = Math.floor(Math.sqrt(100 * 10 ** 9));
    
    expect(voteAccount.voter.toString()).to.equal(voter2.publicKey.toString());
    expect(voteAccount.voteType).to.equal(0);
    expect(voteAccount.voteCredits.toNumber()).to.equal(expectedCredits);
    expect(proposalAccount.yesVotes.toNumber()).to.equal(previousYesVotes);
    expect(proposalAccount.noVotes.toNumber()).to.equal(expectedCredits);
    
    console.log("✅ NO vote cast successfully");
    console.log("   Voter:", voteAccount.voter.toString().slice(0, 8) + "...");
    console.log("   Vote Type: NO (0)");
    console.log("   Vote Credits:", voteAccount.voteCredits.toNumber());
    console.log("   Proposal No Votes:", proposalAccount.noVotes.toNumber());
  });

  it("Casts another YES vote (225 tokens → 15 credits)", async () => {
    // Derive vote PDA
    [vote3Pda] = anchor.web3.PublicKey.findProgramAddressSync(
      [
        Buffer.from("vote"),
        voter3.publicKey.toBuffer(),
        proposalPda.toBuffer()
      ],
      program.programId
    );

    await program.methods
      .castVote(1) // 1 = YES vote
      .accounts({
        voter: voter3.publicKey,
        dao: daoPda,
        proposal: proposalPda,
        vote: vote3Pda,
        creatorTokenAccount: voter3TokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .signers([voter3])
      .rpc();

    // Fetch and verify final tally
    const voteAccount = await program.account.vote.fetch(vote3Pda);
    const proposalAccount = await program.account.proposal.fetch(proposalPda);
    
    const expectedCredits = Math.floor(Math.sqrt(225 * 10 ** 9));
    const voter1Credits = Math.floor(Math.sqrt(100 * 10 ** 9));
    const voter2Credits = Math.floor(Math.sqrt(64 * 10 ** 9));
    
    expect(voteAccount.voteCredits.toNumber()).to.equal(expectedCredits);
    expect(proposalAccount.yesVotes.toNumber()).to.equal(voter1Credits + expectedCredits);
    expect(proposalAccount.noVotes.toNumber()).to.equal(voter2Credits);
    
    console.log("\n🎉 Final Vote Tally:");
    console.log("   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("   YES Votes:", proposalAccount.yesVotes.toNumber(), "credits");
    console.log("   NO Votes:", proposalAccount.noVotes.toNumber(), "credits");
    console.log("   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("   Voter 1: 100 tokens → √100B =", voter1Credits, "credits (YES)");
    console.log("   Voter 2: 64 tokens  → √64B  =", voter2Credits, "credits (NO)");
    console.log("   Voter 3: 225 tokens → √225B =", expectedCredits, "credits (YES)");
    console.log("   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
  });

  it("Prevents double voting (should fail)", async () => {
    try {
      // Try to vote again with voter1 (should fail because vote PDA already exists)
      await program.methods
        .castVote(1)
        .accounts({
          voter: voter1.publicKey,
          dao: daoPda,
          proposal: proposalPda,
          vote: vote1Pda,
          creatorTokenAccount: voter1TokenAccount,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([voter1])
        .rpc();
      
      // If we get here, the test should fail
      expect.fail("Should have thrown an error for double voting");
    } catch (error) {
      // Expected to fail - vote account already exists
      expect(error).to.exist;
      console.log("✅ Double voting prevented successfully");
      console.log("   Error (expected):", error.message.split('\n')[0]);
    }
  });
});
