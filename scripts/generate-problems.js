/* eslint-disable @typescript-eslint/no-require-imports */
// One-off generator for data/problems.json (CommonJS script, not part of the app bundle).
const fs = require("fs");

const sample = JSON.parse(fs.readFileSync("data/problems.sample.json", "utf8"));
const all = [...sample.problems];

function rand(seed, min, max) {
  let x = Math.sin(seed * 9301 + 49297) * 233280;
  x = x - Math.floor(x);
  return min + Math.floor(x * (max - min + 1));
}
function arr(seed, n, min, max) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(rand(seed + i * 17, min, max));
  return out;
}
function tc(input, expected, hidden, ordinal) {
  return { input, expected_output: String(expected), is_hidden: hidden, ordinal };
}

const starters = {
  rangeSum: {
    java: `import java.util.*;
import java.io.*;

class Main {
    public static void main(String[] args) throws Exception {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        int l = sc.nextInt(), r = sc.nextInt();
        System.out.print(rangeSum(a, l, r));
    }

    static int rangeSum(int[] a, int l, int r) {
        // TODO: implement prefix sums
        return 0;
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

long long rangeSum(const vector<int>& a, int l, int r) {
    // TODO: implement prefix sums
    return 0;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n; if (!(cin >> n)) return 0;
    vector<int> a(n);
    for (int& x : a) cin >> x;
    int l, r; cin >> l >> r;
    cout << rangeSum(a, l, r);
    return 0;
}
`,
    python: `import sys

def range_sum(nums, left, right):
    # TODO: implement prefix sums
    return 0

def main():
    data = list(map(int, sys.stdin.read().split()))
    if not data:
        return
    n = data[0]
    nums = data[1:1+n]
    left, right = data[1+n], data[2+n]
    print(range_sum(nums, left, right))

if __name__ == "__main__":
    main()
`
  },
  countMultiples: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt(), k = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        System.out.print(countMultiples(a, k));
    }

    static int countMultiples(int[] a, int k) {
        // TODO: implement
        return 0;
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

int countMultiples(const vector<int>& a, int k) {
    // TODO: implement
    return 0;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n, k; if (!(cin >> n >> k)) return 0;
    vector<int> a(n);
    for (int& x : a) cin >> x;
    cout << countMultiples(a, k);
    return 0;
}
`,
    python: `import sys

def count_multiples(nums, k):
    # TODO: implement
    return 0

data = list(map(int, sys.stdin.read().split()))
if data:
    n, k = data[0], data[1]
    nums = data[2:2+n]
    print(count_multiples(nums, k))
`
  },
  rotateLeft: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt(), k = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        int[] r = rotateLeft(a, k);
        for (int i = 0; i < r.length; i++) {
            if (i > 0) System.out.print(" ");
            System.out.print(r[i]);
        }
    }

    static int[] rotateLeft(int[] a, int k) {
        // TODO: implement O(n) left rotation
        return a;
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

vector<int> rotateLeft(const vector<int>& a, int k) {
    // TODO: implement O(n) left rotation
    return a;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n, k; if (!(cin >> n >> k)) return 0;
    vector<int> a(n);
    for (int& x : a) cin >> x;
    auto r = rotateLeft(a, k);
    for (size_t i = 0; i < r.size(); i++) { if (i) cout << " "; cout << r[i]; }
    return 0;
}
`,
    python: `import sys

def rotate_left(nums, k):
    # TODO: implement O(n) left rotation
    return nums

data = sys.stdin.read().split()
if data:
    n, k = int(data[0]), int(data[1])
    nums = list(map(int, data[2:2+n]))
    print(*rotate_left(nums, k))
`
  },
  pairDiff: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt(), k = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        System.out.print(countPairs(a, k));
    }

    static int countPairs(int[] a, int k) {
        // TODO: implement in O(n log n)
        return 0;
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

int countPairs(vector<int>& a, int k) {
    // TODO: implement in O(n log n)
    return 0;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n, k; if (!(cin >> n >> k)) return 0;
    vector<int> a(n);
    for (int& x : a) cin >> x;
    cout << countPairs(a, k);
    return 0;
}
`,
    python: `import sys

def count_pairs(nums, k):
    # TODO: implement in O(n log n)
    return 0

data = list(map(int, sys.stdin.read().split()))
if data:
    n, k = data[0], data[1]
    nums = data[2:2+n]
    print(count_pairs(nums, k))
`
  },
  longestSumAtMost: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt(), k = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        System.out.print(longestWindow(a, k));
    }

    static int longestWindow(int[] a, int k) {
        // TODO: sliding window; all values are positive
        return 0;
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

int longestWindow(const vector<int>& a, int k) {
    // TODO: sliding window; all values are positive
    return 0;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n, k; if (!(cin >> n >> k)) return 0;
    vector<int> a(n);
    for (int& x : a) cin >> x;
    cout << longestWindow(a, k);
    return 0;
}
`,
    python: `import sys

def longest_window(nums, k):
    # TODO: sliding window; all values are positive
    return 0

data = list(map(int, sys.stdin.read().split()))
if data:
    n, k = data[0], data[1]
    nums = data[2:2+n]
    print(longest_window(nums, k))
`
  },
  lowerBound: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        int target = sc.nextInt();
        System.out.print(lowerBound(a, target));
    }

    static int lowerBound(int[] a, int target) {
        // TODO: O(log n) insertion position
        return 0;
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

int lowerBoundIndex(const vector<int>& a, int target) {
    // TODO: O(log n) insertion position
    return 0;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n; if (!(cin >> n)) return 0;
    vector<int> a(n);
    for (int& x : a) cin >> x;
    int target; cin >> target;
    cout << lowerBoundIndex(a, target);
    return 0;
}
`,
    python: `import sys

def lower_bound_index(nums, target):
    # TODO: O(log n) insertion position
    return 0

data = list(map(int, sys.stdin.read().split()))
if data:
    n = data[0]
    nums = data[1:1+n]
    target = data[1+n]
    print(lower_bound_index(nums, target))
`
  },
  productExceptSelf: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        long[] ans = productExceptSelf(a);
        for (int i = 0; i < ans.length; i++) { if (i > 0) System.out.print(" "); System.out.print(ans[i]); }
    }

    static long[] productExceptSelf(int[] a) {
        // TODO: O(n) without division
        return new long[a.length];
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

vector<long long> productExceptSelf(const vector<int>& a) {
    // TODO: O(n) without division
    return vector<long long>(a.size(), 0);
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n; if (!(cin >> n)) return 0;
    vector<int> a(n);
    for (int& x : a) cin >> x;
    auto ans = productExceptSelf(a);
    for (size_t i = 0; i < ans.size(); i++) { if (i) cout << " "; cout << ans[i]; }
    return 0;
}
`,
    python: `import sys

def product_except_self(nums):
    # TODO: O(n) without division
    return [0] * len(nums)

data = list(map(int, sys.stdin.read().split()))
if data:
    n = data[0]
    nums = data[1:1+n]
    print(*product_except_self(nums))
`
  },
  firstMissingPositive: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        System.out.print(firstMissingPositive(a));
    }

    static int firstMissingPositive(int[] a) {
        // TODO: O(n) time, O(1) extra space
        return 1;
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

int firstMissingPositive(vector<int>& a) {
    // TODO: O(n) time, O(1) extra space
    return 1;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n; if (!(cin >> n)) return 0;
    vector<int> a(n);
    for (int& x : a) cin >> x;
    cout << firstMissingPositive(a);
    return 0;
}
`,
    python: `import sys

def first_missing_positive(nums):
    # TODO: O(n) time, O(1) extra space
    return 1

data = list(map(int, sys.stdin.read().split()))
if data:
    n = data[0]
    nums = data[1:1+n]
    print(first_missing_positive(nums))
`
  },
  slidingMax: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt(), k = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        int[] ans = maxSlidingWindow(a, k);
        for (int i = 0; i < ans.length; i++) { if (i > 0) System.out.print(" "); System.out.print(ans[i]); }
    }

    static int[] maxSlidingWindow(int[] a, int k) {
        // TODO: O(n) monotone deque
        return new int[0];
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

vector<int> maxSlidingWindow(const vector<int>& a, int k) {
    // TODO: O(n) monotone deque
    return {};
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n, k; if (!(cin >> n >> k)) return 0;
    vector<int> a(n);
    for (int& x : a) cin >> x;
    auto ans = maxSlidingWindow(a, k);
    for (size_t i = 0; i < ans.size(); i++) { if (i) cout << " "; cout << ans[i]; }
    return 0;
}
`,
    python: `import sys
from collections import deque

def max_sliding_window(nums, k):
    # TODO: O(n) monotone deque
    return []

data = list(map(int, sys.stdin.read().split()))
if data:
    n, k = data[0], data[1]
    nums = data[2:2+n]
    print(*max_sliding_window(nums, k))
`
  },
  trapWater: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int[] h = new int[n];
        for (int i = 0; i < n; i++) h[i] = sc.nextInt();
        System.out.print(trap(h));
    }

    static long trap(int[] h) {
        // TODO: two pointers
        return 0;
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

long long trapWater(const vector<int>& h) {
    // TODO: two pointers
    return 0;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n; if (!(cin >> n)) return 0;
    vector<int> h(n);
    for (int& x : h) cin >> x;
    cout << trapWater(h);
    return 0;
}
`,
    python: `import sys

def trap(height):
    # TODO: two pointers
    return 0

data = list(map(int, sys.stdin.read().split()))
if data:
    n = data[0]
    height = data[1:1+n]
    print(trap(height))
`
  },
  coinChangeLimited: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int m = sc.nextInt();
        int[] coins = new int[m];
        for (int i = 0; i < m; i++) coins[i] = sc.nextInt();
        int amount = sc.nextInt();
        System.out.print(coinChange(coins, amount));
    }

    static int coinChange(int[] coins, int amount) {
        // TODO: unbounded coin change DP
        return -1;
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

int coinChange(vector<int>& coins, int amount) {
    // TODO: unbounded coin change DP
    return -1;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int m; if (!(cin >> m)) return 0;
    vector<int> coins(m);
    for (int& x : coins) cin >> x;
    int amount; cin >> amount;
    cout << coinChange(coins, amount);
    return 0;
}
`,
    python: `import sys

def coin_change(coins, amount):
    # TODO: unbounded coin change DP
    return -1

data = list(map(int, sys.stdin.read().split()))
if data:
    m = data[0]
    coins = data[1:1+m]
    amount = data[1+m]
    print(coin_change(coins, amount))
`
  },
  components: {
    java: `import java.util.*;

class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt(), m = sc.nextInt();
        int[][] edges = new int[m][2];
        for (int i = 0; i < m; i++) { edges[i][0] = sc.nextInt(); edges[i][1] = sc.nextInt(); }
        System.out.print(countComponents(n, edges));
    }

    static int countComponents(int n, int[][] edges) {
        // TODO: union-find or BFS/DFS
        return 0;
    }
}
`,
    cpp: `#include <bits/stdc++.h>
using namespace std;

int countComponents(int n, const vector<pair<int,int>>& edges) {
    // TODO: union-find or BFS/DFS
    return 0;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(NULL);
    int n, m; if (!(cin >> n >> m)) return 0;
    vector<pair<int,int>> edges(m);
    for (auto& e : edges) cin >> e.first >> e.second;
    cout << countComponents(n, edges);
    return 0;
}
`,
    python: `import sys

def count_components(n, edges):
    # TODO: union-find or BFS/DFS
    return 0

data = list(map(int, sys.stdin.read().split()))
if data:
    n, m = data[0], data[1]
    edges = []
    idx = 2
    for _ in range(m):
        edges.append((data[idx], data[idx+1]))
        idx += 2
    print(count_components(n, edges))
`
  }
};

function rangeSumExpected(a, l, r) { return a.slice(l, r+1).reduce((x,y)=>x+y,0); }
function countMultiplesExpected(a, k) { return a.filter(x=>x%k===0).length; }
function rotateExpected(a, k) { k %= a.length; return [...a.slice(k), ...a.slice(0,k)].join(" "); }
function pairDiffExpected(a, k) {
  const sorted = [...a].sort((x,y)=>x-y);
  let count = 0;
  for (let i=0;i<sorted.length;i++) {
    let lo=i+1, hi=sorted.length-1;
    while(lo<=hi){ const mid=(lo+hi)>>1; const d=sorted[mid]-sorted[i];
      if(d===k){ count++; let x=mid-1; while(x>i && sorted[x]===sorted[mid]){count++;x--;} let y=mid+1; while(y<sorted.length && sorted[y]===sorted[mid]){count++;y++;} break; }
      if(d<k) lo=mid+1; else hi=mid-1;
    }
  }
  return count;
}
function longestSumAtMostExpected(a, k) {
  let sum=0, best=0, l=0;
  for(let r=0;r<a.length;r++){ sum+=a[r]; while(sum>k) sum-=a[l++]; best=Math.max(best,r-l+1); }
  return best;
}
function lowerBoundExpected(a, target) {
  let lo=0, hi=a.length;
  while(lo<hi){ const mid=(lo+hi)>>1; if(a[mid]<target) lo=mid+1; else hi=mid; }
  return lo;
}
function productExceptExpected(a) {
  let p=1; for(const x of a) p*=x;
  return a.map(x=>p/x).join(" ");
}
function firstMissingPositiveExpected(a) {
  const set = new Set(a.filter(x=>x>0));
  let x=1; while(set.has(x)) x++; return x;
}
function slidingMaxExpected(a, k) {
  const out=[]; const dq=[];
  for(let i=0;i<a.length;i++){
    while(dq.length && dq[0]<=i-k) dq.shift();
    while(dq.length && a[dq[dq.length-1]]<=a[i]) dq.pop();
    dq.push(i);
    if(i>=k-1) out.push(a[dq[0]]);
  }
  return out.join(" ");
}
function trapExpected(h) {
  let l=0,r=h.length-1,L=0,R=0,total=0;
  while(l<r){ if(h[l]<h[r]){ total+=Math.max(0,L-h[l]); L=Math.max(L,h[l++]); } else { total+=Math.max(0,R-h[r]); R=Math.max(R,h[r--]); } }
  return total;
}
function coinChangeExpected(coins, amount) {
  const dp=new Array(amount+1).fill(amount+1); dp[0]=0;
  for(let a=1;a<=amount;a++) for(const c of coins) if(c<=a) dp[a]=Math.min(dp[a],dp[a-c]+1);
  return dp[amount] > amount ? -1 : dp[amount];
}
function componentsExpected(n, edges) {
  const parent=[...Array(n).keys()];
  function find(x){ while(parent[x]!==x){ parent[x]=parent[parent[x]]; x=parent[x]; } return x; }
  for(const [u,v] of edges){ const a=find(u),b=find(v); if(a!==b) parent[a]=b; }
  return new Set([...Array(n).keys()].map(find)).size;
}

const templates = [
  {
    slug:"range-sum-query", title:"Range Sum Query Drill", difficulty:"EASY", topics:["Arrays","Prefix Sum"], starter:starters.rangeSum,
    statement:(v)=>`Given an integer array, answer one range-sum query. This drill focuses on building a prefix-sum array so the query is answered in O(1) after O(n) preprocessing.\n\nVariant ${v}: indices are 0-based and the right endpoint is inclusive.\n\nInput:\n- Line 1: n\n- Line 2: n space-separated integers\n- Line 3: l r\n\nOutput:\n- A single integer: sum(nums[l..r]).`,
    constraints:"- `1 <= n <= 10^5`\n- `-10^9 <= nums[i] <= 10^9`\n- `0 <= l <= r < n`",
    cases:(seed)=>{ const a=arr(seed,8+rand(seed+1,0,5),1,20); const l=rand(seed+2,0,2); const r=l+rand(seed+3,2,4); const inp=(arr2)=>String(arr2.length)+"\n"+arr2.join(" ")+"\n"+l+" "+r+"\n"; return [tc(inp(a),rangeSumExpected(a,l,r),false,0),tc(inp(arr(seed+10,7,1,15)),rangeSumExpected(arr(seed+10,7,1,15),0,3),false,1),tc(inp(arr(seed+20,9,1,30)),rangeSumExpected(arr(seed+20,9,1,30),1,5),true,2),tc(inp(arr(seed+30,6,1,50)),rangeSumExpected(arr(seed+30,6,1,50),0,5),true,3),tc(inp(arr(seed+40,10,1,12)),rangeSumExpected(arr(seed+40,10,1,12),2,7),true,4)]; }
  },
  {
    slug:"count-multiples", title:"Count Multiples Drill", difficulty:"EASY", topics:["Arrays","Math"], starter:starters.countMultiples,
    statement:(v)=>`Count how many elements in an array are divisible by a given integer k.\n\nVariant ${v}: handle zero and negative numbers correctly (0 counts as divisible by any non-zero k).\n\nInput:\n- Line 1: n k\n- Line 2: n space-separated integers\n\nOutput:\n- The count of elements divisible by k.`,
    constraints:"- `1 <= n <= 10^5`\n- `1 <= k <= 1000`\n- `-10^9 <= nums[i] <= 10^9`",
    cases:(seed)=>{ const k=rand(seed,2,7); const a=arr(seed+1,10,0,50); const inp=(arr2)=>String(arr2.length)+" "+k+"\n"+arr2.join(" ")+"\n"; return [tc(inp(a),countMultiplesExpected(a,k),false,0),tc(inp(arr(seed+10,8,1,30)),countMultiplesExpected(arr(seed+10,8,1,30),k),false,1),tc(inp(arr(seed+20,12,0,100)),countMultiplesExpected(arr(seed+20,12,0,100),k),true,2),tc(inp(arr(seed+30,6,5,60)),countMultiplesExpected(arr(seed+30,6,5,60),k),true,3),tc(inp(arr(seed+40,9,1,40)),countMultiplesExpected(arr(seed+40,9,1,40),k),true,4)]; }
  },
  {
    slug:"rotate-array-left", title:"Rotate Array Left Drill", difficulty:"EASY", topics:["Arrays"], starter:starters.rotateLeft,
    statement:(v)=>`Given an array and a non-negative integer k, rotate the array to the left by k positions in O(n) time and O(1) extra space.\n\nVariant ${v}: k may be larger than n, so normalize k modulo n.\n\nInput:\n- Line 1: n k\n- Line 2: n space-separated integers\n\nOutput:\n- The rotated array as space-separated integers.`,
    constraints:"- `1 <= n <= 10^5`\n- `0 <= k <= 10^9`\n- `-10^9 <= nums[i] <= 10^9`",
    cases:(seed)=>{ const a=arr(seed,8+rand(seed+1,0,4),1,40); const k=rand(seed+2,1,20); const inp=(arr2)=>String(arr2.length)+" "+k+"\n"+arr2.join(" ")+"\n"; return [tc(inp(a),rotateExpected(a,k),false,0),tc(inp(arr(seed+10,6,1,20)),rotateExpected(arr(seed+10,6,1,20),3),false,1),tc(inp(arr(seed+20,7,1,30)),rotateExpected(arr(seed+20,7,1,30),10),true,2),tc(inp(arr(seed+30,5,1,15)),rotateExpected(arr(seed+30,5,1,15),5),true,3),tc(inp(arr(seed+40,9,1,25)),rotateExpected(arr(seed+40,9,1,25),17),true,4)]; }
  },
  {
    slug:"pairs-with-difference", title:"Pairs With Difference K Drill", difficulty:"EASY", topics:["Two Pointers","Arrays"], starter:starters.pairDiff,
    statement:(v)=>`Given an integer array and a non-negative integer k, count the number of pairs (i, j) with i < j such that abs(nums[i] - nums[j]) == k.\n\nVariant ${v}: duplicate values are counted as separate elements, and k may be zero.\n\nInput:\n- Line 1: n k\n- Line 2: n space-separated integers\n\nOutput:\n- The number of valid pairs (as an integer).`,
    constraints:"- `1 <= n <= 10^5`\n- `0 <= k <= 10^9`\n- `-10^9 <= nums[i] <= 10^9`",
    cases:(seed)=>{ const k=rand(seed,0,6); const a=arr(seed+1,10,0,25); const inp=(arr2)=>String(arr2.length)+" "+k+"\n"+arr2.join(" ")+"\n"; return [tc(inp(a),pairDiffExpected(a,k),false,0),tc(inp(arr(seed+10,8,1,20)),pairDiffExpected(arr(seed+10,8,1,20),k),false,1),tc(inp(arr(seed+20,9,0,30)),pairDiffExpected(arr(seed+20,9,0,30),k),true,2),tc(inp(arr(seed+30,6,2,12)),pairDiffExpected(arr(seed+30,6,2,12),k),true,3),tc(inp(arr(seed+40,7,1,18)),pairDiffExpected(arr(seed+40,7,1,18),k),true,4)]; }
  },
  {
    slug:"longest-window-sum", title:"Longest Window With Sum At Most K Drill", difficulty:"MEDIUM", topics:["Sliding Window","Arrays"], starter:starters.longestSumAtMost,
    statement:(v)=>`Given a positive integer array and an integer k, find the length of the longest contiguous subarray whose sum is at most k.\n\nVariant ${v}: all values are positive, enabling an O(n) sliding-window solution.\n\nInput:\n- Line 1: n k\n- Line 2: n space-separated positive integers\n\nOutput:\n- The maximum length of a valid subarray.`,
    constraints:"- `1 <= n <= 10^5`\n- `1 <= nums[i] <= 10^4`\n- `1 <= k <= 10^9`",
    cases:(seed)=>{ const k=rand(seed+1,10,40); const a=arr(seed+2,10+rand(seed+3,0,5),1,12); const inp=(arr2)=>String(arr2.length)+" "+k+"\n"+arr2.join(" ")+"\n"; return [tc(inp(a),longestSumAtMostExpected(a,k),false,0),tc(inp(arr(seed+10,8,1,9)),longestSumAtMostExpected(arr(seed+10,8,1,9),k),false,1),tc(inp(arr(seed+20,12,1,15)),longestSumAtMostExpected(arr(seed+20,12,1,15),k),true,2),tc(inp(arr(seed+30,7,1,10)),longestSumAtMostExpected(arr(seed+30,7,1,10),k),true,3),tc(inp(arr(seed+40,9,1,8)),longestSumAtMostExpected(arr(seed+40,9,1,8),k),true,4)]; }
  },
  {
    slug:"insert-position", title:"Search Insert Position Drill", difficulty:"MEDIUM", topics:["Binary Search","Arrays"], starter:starters.lowerBound,
    statement:(v)=>`Given a sorted array of distinct integers and a target value, return the index where the target would be inserted to keep the array sorted.\n\nVariant ${v}: if the target exists, return its index; otherwise return the first index where it could be inserted. Use O(log n) time.\n\nInput:\n- Line 1: n\n- Line 2: n sorted space-separated integers\n- Line 3: target\n\nOutput:\n- The insertion index.`,
    constraints:"- `1 <= n <= 10^5`\n- `-10^9 <= nums[i] <= 10^9`\n- `nums` is sorted in ascending order with distinct values.",
    cases:(seed)=>{ let a=[]; let cur=rand(seed,-10,0); for(let i=0;i<10;i++){ cur+=rand(seed+i,1,5); a.push(cur); } const target=rand(seed+30,-5,60); const inp=(arr2,t)=>String(arr2.length)+"\n"+arr2.join(" ")+"\n"+t+"\n"; return [tc(inp(a,target),lowerBoundExpected(a,target),false,0),tc(inp(a,a[4]),lowerBoundExpected(a,a[4]),false,1),tc(inp(a,a[0]-1),lowerBoundExpected(a,a[0]-1),true,2),tc(inp(a,a[a.length-1]+1),lowerBoundExpected(a,a[a.length-1]+1),true,3),tc(inp(a,a[7]),lowerBoundExpected(a,a[7]),true,4)]; }
  },
  {
    slug:"product-except-self-drill", title:"Product of Array Except Self Drill", difficulty:"MEDIUM", topics:["Arrays","Prefix Sum"], starter:starters.productExceptSelf,
    statement:(v)=>`Given an array of integers, return an array where answer[i] is the product of all elements except nums[i].\n\nVariant ${v}: solve in O(n) without using division. Use prefix and suffix products. Assume no zeros in this drill.\n\nInput:\n- Line 1: n\n- Line 2: n space-separated integers (no zeros)\n\nOutput:\n- n space-separated answers.`,
    constraints:"- `2 <= n <= 10^5`\n- `-100 <= nums[i] <= 100`\n- `nums[i] != 0`",
    cases:(seed)=>{ const a=arr(seed,5+rand(seed+1,0,4),1,9); const inp=(arr2)=>String(arr2.length)+"\n"+arr2.join(" ")+"\n"; return [tc(inp(a),productExceptExpected(a),false,0),tc(inp(arr(seed+10,4,1,10)),productExceptExpected(arr(seed+10,4,1,10)),false,1),tc(inp(arr(seed+20,6,2,7)),productExceptExpected(arr(seed+20,6,2,7)),true,2),tc(inp(arr(seed+30,5,1,12)),productExceptExpected(arr(seed+30,5,1,12)),true,3),tc(inp(arr(seed+40,7,1,6)),productExceptExpected(arr(seed+40,7,1,6)),true,4)]; }
  },
  {
    slug:"first-missing-positive-drill", title:"First Missing Positive Drill", difficulty:"MEDIUM", topics:["Arrays","Hash Map"], starter:starters.firstMissingPositive,
    statement:(v)=>`Given an unsorted integer array, return the smallest missing positive integer.\n\nVariant ${v}: aim for O(n) time and O(1) extra space by placing each value x (1 <= x <= n) at index x-1.\n\nInput:\n- Line 1: n\n- Line 2: n space-separated integers\n\nOutput:\n- The smallest missing positive integer.`,
    constraints:"- `1 <= n <= 10^5`\n- `-2^31 <= nums[i] <= 2^31 - 1`",
    cases:(seed)=>{ const a=arr(seed,8,0,10); const inp=(arr2)=>String(arr2.length)+"\n"+arr2.join(" ")+"\n"; return [tc(inp(a),firstMissingPositiveExpected(a),false,0),tc(inp([1,2,3,4]),firstMissingPositiveExpected([1,2,3,4]),false,1),tc(inp([7,8,9,11,12]),firstMissingPositiveExpected([7,8,9,11,12]),true,2),tc(inp([1,1,2,2,3]),firstMissingPositiveExpected([1,1,2,2,3]),true,3),tc(inp(arr(seed+40,6,-3,6)),firstMissingPositiveExpected(arr(seed+40,6,-3,6)),true,4)]; }
  },
  {
    slug:"sliding-window-max-drill", title:"Sliding Window Maximum Drill", difficulty:"HARD", topics:["Sliding Window","Deque","Heap"], starter:starters.slidingMax,
    statement:(v)=>`Given an integer array and a window size k, return the maximum value in each sliding window of size k as it moves from left to right.\n\nVariant ${v}: solve in O(n) using a monotonic deque.\n\nInput:\n- Line 1: n k\n- Line 2: n space-separated integers\n\nOutput:\n- The maxima of each window, space-separated.`,
    constraints:"- `1 <= n <= 10^5`\n- `1 <= k <= n`\n- `-10^9 <= nums[i] <= 10^9`",
    cases:(seed)=>{ const k=rand(seed,2,4); const a=arr(seed+1,9+rand(seed+2,0,4),1,40); const inp=(arr2)=>String(arr2.length)+" "+k+"\n"+arr2.join(" ")+"\n"; return [tc(inp(a),slidingMaxExpected(a,k),false,0),tc(inp(arr(seed+10,7,1,50)),slidingMaxExpected(arr(seed+10,7,1,50),k),false,1),tc(inp(arr(seed+20,8,1,30)),slidingMaxExpected(arr(seed+20,8,1,30),k),true,2),tc(inp(arr(seed+30,6,1,25)),slidingMaxExpected(arr(seed+30,6,1,25),k),true,3),tc(inp(arr(seed+40,10,1,60)),slidingMaxExpected(arr(seed+40,10,1,60),k),true,4)]; }
  },
  {
    slug:"trapping-rain-drill", title:"Trapping Rain Water Drill", difficulty:"HARD", topics:["Two Pointers","Stack","Arrays"], starter:starters.trapWater,
    statement:(v)=>`Given n non-negative heights representing an elevation map, compute how much water it traps after raining.\n\nVariant ${v}: solve with two pointers in O(n) time and O(1) space.\n\nInput:\n- Line 1: n\n- Line 2: n space-separated heights\n\nOutput:\n- A single integer: total trapped water.`,
    constraints:"- `1 <= n <= 10^5`\n- `0 <= height[i] <= 10^5`",
    cases:(seed)=>{ const a=arr(seed,10+rand(seed+1,0,4),0,12); const inp=(arr2)=>String(arr2.length)+"\n"+arr2.join(" ")+"\n"; return [tc(inp(a),trapExpected(a),false,0),tc(inp([0,1,0,2,1,0,1,3,2,1,2,1]),trapExpected([0,1,0,2,1,0,1,3,2,1,2,1]),false,1),tc(inp(arr(seed+20,9,0,15)),trapExpected(arr(seed+20,9,0,15)),true,2),tc(inp(arr(seed+30,7,0,10)),trapExpected(arr(seed+30,7,0,10)),true,3),tc(inp(arr(seed+40,11,0,20)),trapExpected(arr(seed+40,11,0,20)),true,4)]; }
  },
  {
    slug:"coin-change-drill", title:"Coin Change Drill", difficulty:"HARD", topics:["Dynamic Programming","Arrays"], starter:starters.coinChangeLimited,
    statement:(v)=>`Given coin denominations and an amount, return the fewest number of coins needed to make that amount. You have unlimited coins of each denomination. Return -1 if impossible.\n\nVariant ${v}: use bottom-up dynamic programming.\n\nInput:\n- Line 1: m\n- Line 2: m space-separated coin values\n- Line 3: amount\n\nOutput:\n- The minimum number of coins, or -1.`,
    constraints:"- `1 <= m <= 12`\n- `1 <= coins[i] <= 1000`\n- `0 <= amount <= 10^4`",
    cases:(seed)=>{ const coins=[1,rand(seed+1,2,5),rand(seed+2,6,11)]; const amount=rand(seed+3,10,60); const inp=(c,amt)=>String(c.length)+"\n"+c.join(" ")+"\n"+amt+"\n"; return [tc(inp(coins,amount),coinChangeExpected(coins,amount),false,0),tc(inp([1,2,5],11),coinChangeExpected([1,2,5],11),false,1),tc(inp([2,5,10],amount),coinChangeExpected([2,5,10],amount),true,2),tc(inp([1,3,4],amount),coinChangeExpected([1,3,4],amount),true,3),tc(inp([3,7],amount),coinChangeExpected([3,7],amount),true,4)]; }
  },
  {
    slug:"connected-components-drill", title:"Number of Connected Components Drill", difficulty:"HARD", topics:["Graphs","Union Find","DFS"], starter:starters.components,
    statement:(v)=>`Given n nodes labeled 0..n-1 and m undirected edges, count the number of connected components in the graph.\n\nVariant ${v}: use union-find with path compression for near-constant time operations.\n\nInput:\n- Line 1: n m\n- Next m lines: u v (0-indexed)\n\nOutput:\n- The number of connected components.`,
    constraints:"- `1 <= n <= 10^5`\n- `0 <= m <= 2 * 10^5`\n- `0 <= u, v < n`",
    cases:(seed)=>{ const n=6+rand(seed,0,4); const m=rand(seed+1,2,6); const edges=[]; for(let i=0;i<m;i++) edges.push([rand(seed+i*2,n),rand(seed+i*2+1,n)]); const inp=(nodes,es)=>String(nodes)+" "+es.length+"\n"+es.map(e=>e.join(" ")).join("\n")+"\n"; return [tc(inp(n,edges),componentsExpected(n,edges),false,0),tc(inp(5,[[0,1],[1,2],[3,4]]),componentsExpected(5,[[0,1],[1,2],[3,4]]),false,1),tc(inp(n,[[0,1],[2,3]]),componentsExpected(n,[[0,1],[2,3]]),true,2),tc(inp(n,[]),componentsExpected(n,[]),true,3),tc(inp(n,edges),componentsExpected(n,edges),true,4)]; }
  }
];

let count = 0;
for (const t of templates) {
  for (let v = 1; v <= 33; v++) {
    const seed = count + v * 101;
    const slug = `${t.slug}-${String(v).padStart(3, "0")}`;
    all.push({
      slug,
      title: `${t.title} #${v}`,
      difficulty: t.difficulty,
      topics: t.topics,
      statement_markdown: t.statement(v),
      constraints_markdown: t.constraints,
      starter_code: t.starter,
      time_limit_ms: t.difficulty === "HARD" ? 3000 : 2000,
      memory_limit_mb: 256,
      is_active: true,
      test_cases: t.cases(seed, v)
    });
    count++;
  }
}

fs.writeFileSync("data/problems.json", JSON.stringify({ problems: all }, null, 2));
const by = { EASY:0, MEDIUM:0, HARD:0 };
for (const p of all) by[p.difficulty]++;
console.log("generated", all.length, "problems", by);
