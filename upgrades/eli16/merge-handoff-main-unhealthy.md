# See why a passing change could not merge

When a change passes but main is unhealthy, the verifier can now say that directly if the tested base still matches main. It still asks for a fresh check. The audit can distinguish this case from a run whose base moved.
