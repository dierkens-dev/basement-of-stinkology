export default defineEventHandler(() => {
  throw createError({
    statusCode: 403,
    statusMessage: "Invite Only",
    data: {
      fieldErrors: {},
      formErrors: [
        "Accounts are invite-only. Ask a group admin for an invitation.",
      ],
    },
  });
});
